-- Market map (gtm-skills 01-08): small additions the map sections need.
-- adoption: which rows are the product's own, plus a note (registry, last release) and the API URL the value came from.
alter table research.adoption_metrics
  add column if not exists own boolean not null default false,
  add column if not exists note text,
  add column if not exists url text;
-- benchmarks: the vendor name as published (the competitor row is linked when it exists).
alter table research.benchmarks add column if not exists vendor text;
-- target companies: the workload the account runs today, in its own words.
alter table crm.accounts add column if not exists workload text;
-- people found by the map are matched by GitHub login on refresh.
create index if not exists people_github_login_idx on crm.people (workspace_id, lower(github_login));
