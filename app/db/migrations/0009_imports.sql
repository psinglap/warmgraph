-- One row per completed data import into a workspace (e.g. the Luma scout tables), so re-runs skip it.
create table ops.imports (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  source text not null,
  finished_at timestamptz not null default now(),
  counts jsonb not null default '{}',
  primary key (workspace_id, source)
);
alter table ops.imports enable row level security;
create policy tenant_isolation on ops.imports using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
