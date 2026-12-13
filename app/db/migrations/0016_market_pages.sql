-- Market pages (Problems & use cases, Benchmarks, People, Distribution): problems rising from live-signal patterns,
-- extra tags linked to a problem page, people contact state, and listing platforms with their status.
-- Customer-agnostic: nothing is seeded here.

-- ─────────────────────────────────────────────── problems & use cases rising from live signals
create table if not exists research.problem_candidates (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  name text not null,
  kind content.topic_kind not null default 'problem',
  signals_14d int not null default 0,
  last_7d int not null default 0,
  prev_7d int not null default 0,
  phrases text[] not null default '{}',
  examples jsonb not null default '[]',            -- [{id, title, url, platform, found_at}]
  reason text,                                     -- "5 signals in 14 days" / "rising: 4 this week, 1 the week before"
  status text not null default 'open' check (status in ('open','added','dismissed')),
  topic_id uuid references content.topics(id) on delete set null,
  detected_at timestamptz not null default now(),
  decided_by uuid references core.users(id),
  decided_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (workspace_id, tag_id)
);
create index if not exists problem_candidates_status_idx on research.problem_candidates (workspace_id, status);

-- Signal tags that feed a problem page besides the map's origin links (a candidate added as a problem).
create table if not exists content.topic_tags (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  topic_id uuid not null references content.topics(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  primary key (topic_id, tag_id)
);
create index if not exists topic_tags_tag_idx on content.topic_tags (workspace_id, tag_id);

-- ─────────────────────────────────────────────── people: contacted state
alter table crm.people
  add column if not exists contacted_at timestamptz,
  add column if not exists contacted_by uuid references core.users(id);

-- ─────────────────────────────────────────────── distribution: listing platforms where similar products are listed
alter table research.distribution_channels
  add column if not exists listing_kind text,                 -- directory, marketplace, awesome_list, integration, comparison, launch, review, registry
  add column if not exists competitors_listed text[] not null default '{}',
  add column if not exists listing_evidence jsonb not null default '[]',   -- [{competitor, url}]
  add column if not exists listing_url text,                  -- where to submit / list
  add column if not exists action text,                       -- "List here", "Post a launch", "Submit to awesome-list", …
  add column if not exists status text not null default 'suggested',
  add column if not exists listed_url text,                   -- the owner's own listing once live
  add column if not exists status_changed_at timestamptz,
  add column if not exists audience_text text;                -- audience as published, when not a single number
alter table research.distribution_channels drop constraint if exists distribution_channels_status_check;
alter table research.distribution_channels
  add constraint distribution_channels_status_check check (status in ('suggested','in_progress','listed','skipped'));

do $$
declare r record;
begin
  for r in select * from (values ('research','problem_candidates'), ('content','topic_tags')) as t(s, n)
  loop
    execute format('alter table %I.%I enable row level security', r.s, r.n);
    execute format('alter table %I.%I force row level security', r.s, r.n);
    execute format('drop policy if exists tenant_isolation on %I.%I', r.s, r.n);
    execute format('create policy tenant_isolation on %I.%I using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace())', r.s, r.n);
    execute format('grant select, insert, update, delete on %I.%I to warmgraph_app', r.s, r.n);
  end loop;
end $$;
drop trigger if exists touch_updated_at on research.problem_candidates;
create trigger touch_updated_at before update on research.problem_candidates for each row execute function core.touch_updated_at();
