-- Benchmarks worth running: where no comparable published number exists, or a run would prove a winning metric.
create table if not exists research.benchmark_suggestions (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  metric text,
  versus text[] not null default '{}',
  why text,
  how text,
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table research.benchmark_suggestions enable row level security;
alter table research.benchmark_suggestions force row level security;
drop policy if exists tenant_isolation on research.benchmark_suggestions;
create policy tenant_isolation on research.benchmark_suggestions using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
grant select, insert, update, delete on research.benchmark_suggestions to warmgraph_app;
