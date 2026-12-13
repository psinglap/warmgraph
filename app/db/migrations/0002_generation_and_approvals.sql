-- Who writes drafts, who produced each record, and what may go out without a click.

create type core.generation_mode as enum ('warmgraph','my_claude');
create type core.created_via as enum ('app','mcp','warmgraph_ai','import');

alter table core.workspaces
  add column generation_mode core.generation_mode not null default 'warmgraph',
  add column onboarded_at timestamptz;

alter table engage.messages add column created_via core.created_via not null default 'app';
alter table content.posts   add column created_via core.created_via not null default 'app';
alter table signals.signals add column created_via core.created_via not null default 'warmgraph_ai';

-- MCP access levels
alter table core.oauth_grants
  add constraint oauth_grants_scopes_check check (scopes <@ array['read','draft','publish']::text[]);
alter table core.api_keys add column scopes text[] not null default array['read','draft'];
alter table core.api_keys
  add constraint api_keys_scopes_check check (scopes <@ array['read','draft','publish']::text[]);

-- Per-action approval policy. Default (no row) = needs a click in Warmgraph.
create type company.approval_action as enum ('publish_post','send_email','post_reply','schedule_post');
create table company.approval_policies (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  action company.approval_action not null,
  auto_approve boolean not null default false,
  updated_by uuid references core.users(id),
  updated_at timestamptz not null default now(),
  primary key (workspace_id, action)
);
alter table company.approval_policies enable row level security;
alter table company.approval_policies force row level security;
create policy tenant_isolation on company.approval_policies
  using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());

-- Application role: the API and workers connect as this role, so row-level security applies.
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'warmgraph_app') then
    create role warmgraph_app login password 'warmgraph_app';
  end if;
end $$;
grant usage on schema core, company, research, crm, signals, engage, content, analytics, integrations, billing, ops to warmgraph_app;
grant select, insert, update, delete on all tables in schema core, company, research, crm, signals, engage, content, analytics, integrations, billing, ops to warmgraph_app;
grant execute on all functions in schema core to warmgraph_app;
alter default privileges in schema core, company, research, crm, signals, engage, content, analytics, integrations, billing, ops
  grant select, insert, update, delete on tables to warmgraph_app;

-- Tables a signed-in user needs before a workspace is chosen (their own memberships).
create policy member_self on core.workspace_members
  using (user_id = nullif(current_setting('app.user_id', true), '')::uuid
         or workspace_id = core.current_workspace());
create policy member_workspaces on core.workspaces
  using (id in (select workspace_id from core.workspace_members
                where user_id = nullif(current_setting('app.user_id', true), '')::uuid));
