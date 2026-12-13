-- Signal-led flow: the profile holds what to listen for; problems are patterns across live signals (one name for
-- problems and use cases) with a suggested blog and GitHub use case; people and companies come from the signals
-- and are enriched as targets. Customer-agnostic: nothing is seeded here.

-- ─────────────────────────────────────────────── profile: what we listen for
alter type signals.tag_group add value if not exists 'topic';

-- ─────────────────────────────────────────────── problems from signal patterns
alter table research.pains
  add column if not exists summary text,                     -- the pattern in one or two sentences
  add column if not exists signals_matched int not null default 0,
  add column if not exists blog_title text,
  add column if not exists blog_angle text,
  add column if not exists repo_name text,
  add column if not exists repo_idea text,
  add column if not exists from_signals boolean not null default false;

create table if not exists research.pain_signals (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  pain_id uuid not null references research.pains(id) on delete cascade,
  signal_id uuid not null references signals.signals(id) on delete cascade,
  primary key (pain_id, signal_id)
);
create index if not exists pain_signals_signal_idx on research.pain_signals (workspace_id, signal_id);

-- ─────────────────────────────────────────────── people: enriched, from signals
alter table crm.people
  add column if not exists role_kind text check (role_kind in ('champion','advocate','buyer','user')),
  add column if not exists why_them text,
  add column if not exists opener text,
  add column if not exists bio text,
  add column if not exists team text,
  add column if not exists profiles jsonb not null default '[]',   -- [{kind: github|linkedin|x|site|blog|talk|devto|stack_overflow|hn|podcast, url, label}]
  add column if not exists enriched_at timestamptz;

-- ─────────────────────────────────────────────── companies: target accounts, enriched
alter table crm.accounts
  add column if not exists website text,
  add column if not exists linkedin_url text,
  add column if not exists hq text,
  add column if not exists employee_range text,
  add column if not exists funding_stage text,
  add column if not exists last_round text,
  add column if not exists why_now text,
  add column if not exists fit_score smallint check (fit_score between 0 and 100),
  add column if not exists tech_stack text[] not null default '{}',
  add column if not exists hiring_note text,
  add column if not exists moving_off text,
  add column if not exists enrichment jsonb not null default '[]',  -- [{field, value, url, date, conf: V|P|U}]
  add column if not exists enriched_at timestamptz;

create table if not exists crm.account_pains (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  account_id uuid not null references crm.accounts(id) on delete cascade,
  pain_id uuid not null references research.pains(id) on delete cascade,
  primary key (account_id, pain_id)
);

do $$
declare r record;
begin
  for r in select * from (values ('research','pain_signals'), ('crm','account_pains')) as t(s, n)
  loop
    execute format('alter table %I.%I enable row level security', r.s, r.n);
    execute format('alter table %I.%I force row level security', r.s, r.n);
    execute format('drop policy if exists tenant_isolation on %I.%I', r.s, r.n);
    execute format('create policy tenant_isolation on %I.%I using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace())', r.s, r.n);
    execute format('grant select, insert, update, delete on %I.%I to warmgraph_app', r.s, r.n);
  end loop;
end $$;
