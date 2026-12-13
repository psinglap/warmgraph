-- GTM skills alignment (gtm-skills/ 00–23): customer profile fields, brand context, per-tag context terms,
-- the content hub (topics = problems & use cases, problem threads, platform cards), market-map sections
-- (adoption, benchmarks, people), and relationships kept in Warmgraph's own CRM (no external CRM).
-- Everything is customer-agnostic: no customer's values are seeded here.

-- ─────────────────────────────────────────────── enums (new values are only used by later statements' callers)
alter type signals.tag_group add value if not exists 'adjacent';
alter type ops.job_kind add value if not exists 'threads_daily';
alter type ops.job_kind add value if not exists 'golive_check';

-- ─────────────────────────────────────────────── 00 customer profile (no approval step)
alter table company.profiles
  add column if not exists product_name text,
  add column if not exists open_source_relation text,       -- e.g. "built on the open-source X project"
  add column if not exists strong_today text[] not null default '{}',
  add column if not exists missing text[] not null default '{}',
  add column if not exists voice text,
  add column if not exists own_repos text[] not null default '{}',
  add column if not exists own_benchmarks text[] not null default '{}',
  add column if not exists axis_x_label text,               -- usecase-map axes (the two decisive requirements)
  add column if not exists axis_y_label text;

-- ─────────────────────────────────────────────── 00b brand context
create table company.brand (
  workspace_id uuid primary key references core.workspaces(id) on delete cascade,
  narrative text,                                           -- problem → who → why now → answer → proof
  voice text,
  voice_good text,
  voice_bad text,
  logo_rules text,
  image_style text,
  sources text,                                             -- where the shared brand files live
  updated_at timestamptz not null default now()
);
create type company.brand_term_kind as enum ('name','avoid');
create table company.brand_terms (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind company.brand_term_kind not null,
  term text not null,                                       -- name to use, or word/claim to avoid
  note text,                                                -- what it refers to / why to avoid / use instead
  position int not null default 0,
  unique (workspace_id, kind, term)
);
create type company.color_role as enum ('primary','accent','status','neutral');
create table company.brand_colors (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  role company.color_role not null,
  name text not null,
  light text not null,                                      -- hex for light backgrounds
  dark text not null,                                       -- hex for dark backgrounds
  position int not null default 0
);
alter table company.brand_assets
  add column if not exists name text,
  add column if not exists url text;                        -- logo file URL or font name/URL
create table company.brand_changes (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  change_text text not null,
  changed_by uuid references core.users(id),
  at timestamptz not null default now()
);

-- ─────────────────────────────────────────────── claims: who approved and when
alter table company.claims
  add column if not exists approved_by uuid references core.users(id),
  add column if not exists approved_at timestamptz;

-- ─────────────────────────────────────────────── 09 per-tag context terms (adjacent markets)
-- A tag with its own terms needs an audience word AND an infrastructure/context word nearby instead of the
-- workspace's category words, so adjacent-market groups aren't all dropped.
create type signals.tag_term_kind as enum ('audience','context');
create table signals.tag_context_terms (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  kind signals.tag_term_kind not null,
  term text not null,
  primary key (tag_id, kind, term)
);

-- ─────────────────────────────────────────────── raw pulls kept in the database (G4)
alter table research.raw_pulls
  alter column storage_key drop not null,
  add column if not exists payload jsonb;
alter table research.pains add column if not exists volume_note text;

-- ─────────────────────────────────────────────── 01 adoption, 03 benchmarks
create table research.market_anchors (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  value text not null,                                      -- the big number as shown
  label text not null,
  note text,                                                -- popover text: what it is
  source_id uuid references research.sources(id),
  position int not null default 0
);
alter table research.adoption_metrics
  add column if not exists subject text,                    -- repo / package / channel name
  add column if not exists label core.fact_label;
alter table research.benchmarks
  add column if not exists label core.fact_label not null default 'UNVERIFIED',
  add column if not exists hardware text,
  add column if not exists unit text;
create table research.headline_tiles (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  value text not null,                                      -- "4×", "−60%"
  metric text not null,
  comparison text,                                          -- "a vs b, condition"
  source_id uuid references research.sources(id),
  traceable boolean not null default true,
  position int not null default 0
);
create type research.attr_rating as enum ('strength','tradeoff','gap');
create table research.competitor_attributes (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  competitor_id uuid references company.competitors(id) on delete cascade,  -- null = the company itself
  attribute text not null,                                  -- runtime, storage, API compatibility, licence …
  value text not null,
  rating research.attr_rating not null,
  unique nulls not distinct (workspace_id, competitor_id, attribute)
);

-- ─────────────────────────────────────────────── 04 use-case map details
alter table research.use_cases
  add column if not exists axis_x_text text,                -- "~100 ms"
  add column if not exists axis_y_text text,                -- "~3 days"
  add column if not exists budget_source text,              -- published source or "practitioner norm"
  add column if not exists includes text[] not null default '{}';

-- ─────────────────────────────────────────────── 06 active people, 10 relationships (own CRM, no Attio)
alter table crm.people
  add column if not exists company_name text,               -- as listed by the person (current company)
  add column if not exists target_account_id uuid references crm.accounts(id) on delete set null,
  add column if not exists what_they_did text,
  add column if not exists what_they_did_url text,
  add column if not exists first_step text,
  add column if not exists contact_first boolean not null default false,
  add column if not exists linkedin_mark text check (linkedin_mark in ('self','probable','search')),
  add column if not exists bluesky text,
  add column if not exists lead_source text;
create index if not exists people_target_account_idx on crm.people (workspace_id, target_account_id);
alter table crm.network_imports
  add column if not exists source text not null default 'linkedin_csv',
  add column if not exists matched int not null default 0;
alter table crm.accounts
  add column if not exists slide_url text,
  add column if not exists kit_url text,
  add column if not exists repo_url text,
  add column if not exists leader_note text;

-- ─────────────────────────────────────────────── content hub: topics (problems & use cases)
create type content.topic_kind as enum ('problem','use_case');
create type content.topic_stage as enum ('draft','ready_for_content','content_in_progress','in_review','ready_to_go_live','live');
create table content.topics (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind content.topic_kind not null,
  pain_id uuid references research.pains(id) on delete set null,
  use_case_id uuid references research.use_cases(id) on delete set null,
  title text not null,
  stage content.topic_stage not null default 'draft',
  core_message text,
  -- single source of truth for links: change here and every post/thread follows
  blog_url text, blog_live boolean not null default false,
  doc_url text, doc_live boolean not null default false,
  code_url text, code_live boolean not null default false,
  preview_url text,
  brief_url text,                                           -- "why it matters" brief
  owner_user_id uuid references core.users(id),
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index on content.topics (workspace_id, pain_id) where pain_id is not null;
create unique index on content.topics (workspace_id, use_case_id) where use_case_id is not null;

-- ─────────────────────────────────────────────── 23 problem threads
create type content.thread_status as enum ('waiting_for_blog','to_review','changes_needed','approved','posted','skipped');
create type content.thread_source as enum ('backfill','live_signal','weekly_search');
create table content.threads (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,
  title text not null,
  url text not null,
  url_hash text generated always as (md5(lower(rtrim(url, '/')))) stored,
  place text,                                               -- repo, subreddit, tag
  opened_on date,
  last_activity_on date,
  status content.thread_status not null default 'waiting_for_blog',
  source content.thread_source not null default 'backfill',
  signal_id uuid references signals.signals(id) on delete set null,
  account_id uuid references crm.accounts(id) on delete set null,   -- author's company when it is a target
  competitor_owned boolean not null default false,          -- help only, no product line, no link
  why_it_fits text,
  draft_comment text,                                       -- may hold {BLOG} / {CODE} markers, filled at review
  comment_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, url_hash)                           -- one row per thread, even if it fits two problems
);
create table content.thread_topics (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  thread_id uuid not null references content.threads(id) on delete cascade,
  topic_id uuid not null references content.topics(id) on delete cascade,
  primary key (thread_id, topic_id)
);

-- ─────────────────────────────────────────────── content hub: posts and platform cards
alter table content.posts
  add column if not exists topic_id uuid references content.topics(id) on delete set null,
  add column if not exists links_to text check (links_to in ('blog','doc','code')),
  add column if not exists why text,                        -- the problem/use case it answers and why this platform
  add column if not exists post_type text check (post_type in ('text','image','carousel','video','link_preview')),
  add column if not exists post_link text,                  -- link used inside the text
  add column if not exists publish_method text check (publish_method in ('auto','one_click','manual','website')),
  add column if not exists reviewer_user_id uuid references core.users(id),
  add column if not exists fact_sheet jsonb not null default '[]',   -- [{claim, source}]
  add column if not exists hooks jsonb not null default '[]';        -- alternative openers/titles
create index if not exists posts_topic_idx on content.posts (workspace_id, topic_id);

create table content.platform_settings (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,
  enabled boolean not null default true,
  publish_method text not null default 'manual' check (publish_method in ('auto','one_click','manual','website')),
  position int not null default 0,
  primary key (workspace_id, platform)
);

-- Go-live gate also follows the post's topic: a post that links to a blog/doc/code waits until that link is live.
create or replace view content.post_gate with (security_invoker = true) as
select p.workspace_id, p.id as post_id,
       case when p.gate_asset_id is not null and not coalesce(a.is_live, false)
              then '⛔ waiting on ' || coalesce(a.title, 'linked asset')
            when p.links_to = 'blog' and t.id is not null and not t.blog_live then '⛔ waiting on the blog'
            when p.links_to = 'doc'  and t.id is not null and not t.doc_live  then '⛔ waiting on the doc'
            when p.links_to = 'code' and t.id is not null and not t.code_live then '⛔ waiting on the code'
            else '✅ clear' end as gate,
       not ((p.gate_asset_id is not null and not coalesce(a.is_live, false))
            or (p.links_to = 'blog' and t.id is not null and not t.blog_live)
            or (p.links_to = 'doc'  and t.id is not null and not t.doc_live)
            or (p.links_to = 'code' and t.id is not null and not t.code_live)) as is_clear
from content.posts p
left join company.assets a on a.id = p.gate_asset_id
left join content.topics t on t.id = p.topic_id;

-- ─────────────────────────────────────────────── row-level security, grants, updated_at triggers for new tables
do $$
declare r record;
begin
  for r in select * from (values
      ('company','brand'), ('company','brand_terms'), ('company','brand_colors'), ('company','brand_changes'),
      ('signals','tag_context_terms'), ('research','market_anchors'), ('research','headline_tiles'),
      ('research','competitor_attributes'), ('content','topics'), ('content','threads'), ('content','thread_topics'),
      ('content','platform_settings')) as t(s, n)
  loop
    execute format('alter table %I.%I enable row level security', r.s, r.n);
    execute format('alter table %I.%I force row level security', r.s, r.n);
    execute format('create policy tenant_isolation on %I.%I using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace())', r.s, r.n);
    execute format('grant select, insert, update, delete on %I.%I to warmgraph_app', r.s, r.n);
  end loop;
end $$;
create trigger touch_updated_at before update on company.brand for each row execute function core.touch_updated_at();
create trigger touch_updated_at before update on content.topics for each row execute function core.touch_updated_at();
create trigger touch_updated_at before update on content.threads for each row execute function core.touch_updated_at();
grant select on content.post_gate to warmgraph_app;
