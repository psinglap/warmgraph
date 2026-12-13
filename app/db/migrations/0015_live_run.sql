-- Live run: one orchestrated run of every agent for a workspace (market map phases, then live signals,
-- problems & use cases sync, problem threads and content drafts). Map phases keep their own rows in
-- research.map_phase_runs (linked by map_run_id); the agents after the map get one row each here.
-- Drafts only: nothing in a live run publishes, posts or sends.

create table if not exists ops.live_runs (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  url text,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  map_run_id uuid references research.map_runs(id) on delete set null,
  model_label text,
  no_model boolean not null default false,
  triggered_by uuid references core.users(id),
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists live_runs_ws_created on ops.live_runs (workspace_id, created_at desc);

create table if not exists ops.live_run_agents (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  run_id uuid not null references ops.live_runs(id) on delete cascade,
  agent text not null,
  position smallint not null,
  status text not null default 'waiting' check (status in ('waiting','running','done','failed','skipped')),
  counts jsonb not null default '{}',
  note text,
  error text,
  started_at timestamptz,
  finished_at timestamptz,
  unique (run_id, agent)
);

do $$
declare r record;
begin
  for r in select * from (values ('ops','live_runs'), ('ops','live_run_agents')) v(s, n) loop
    execute format('alter table %I.%I enable row level security', r.s, r.n);
    execute format('alter table %I.%I force row level security', r.s, r.n);
    execute format('drop policy if exists tenant_isolation on %I.%I', r.s, r.n);
    execute format('create policy tenant_isolation on %I.%I using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace())', r.s, r.n);
    execute format('grant select, insert, update, delete on %I.%I to warmgraph_app', r.s, r.n);
  end loop;
end $$;
