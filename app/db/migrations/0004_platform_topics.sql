-- Topics to browse per platform, beyond keyword search: Stack Overflow tags, dev.to tags, subreddits.
-- (The live-signals routine hard-coded these; here each workspace edits them.)
create table signals.platform_topics (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,
  topic text not null,
  primary key (workspace_id, platform, topic)
);
alter table signals.platform_topics enable row level security;
alter table signals.platform_topics force row level security;
create policy tenant_isolation on signals.platform_topics
  using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
grant select, insert, update, delete on signals.platform_topics to warmgraph_app;

-- Traction thresholds per platform (rules before any model). Defaults from the routine's quality gate.
create table signals.traction_rules (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,
  min_score int not null default 0,
  min_comments int not null default 0,
  min_views int not null default 0,
  unanswered_only boolean not null default false,
  primary key (workspace_id, platform)
);
alter table signals.traction_rules enable row level security;
alter table signals.traction_rules force row level security;
create policy tenant_isolation on signals.traction_rules
  using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
grant select, insert, update, delete on signals.traction_rules to warmgraph_app;
