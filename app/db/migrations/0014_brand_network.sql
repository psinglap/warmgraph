-- 10 relationships: review list for warm-network matches (a connection's listed company → an account).
-- A match is shown only after someone confirms it (same-name companies and ex-employees are common false positives).
-- Customer-agnostic: nothing is seeded here.

alter type crm.record_origin add value if not exists 'network';

create type crm.match_status as enum ('pending','confirmed','rejected');
create table crm.network_matches (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  person_id uuid not null references crm.people(id) on delete cascade,
  account_id uuid not null references crm.accounts(id) on delete cascade,
  company_listed text,                                      -- the company as written in the export
  matched_on text not null,                                 -- the alias that matched
  exact boolean not null default false,                     -- whole name matched, not just a prefix
  status crm.match_status not null default 'pending',
  reviewed_by uuid references core.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (person_id, account_id)
);
create index on crm.network_matches (workspace_id, status);
create index on crm.network_matches (workspace_id, account_id);
create index if not exists network_connections_person_idx on crm.network_connections (workspace_id, person_id);

alter table crm.network_matches enable row level security;
alter table crm.network_matches force row level security;
create policy tenant_isolation on crm.network_matches using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace());
grant select, insert, update, delete on crm.network_matches to warmgraph_app;
