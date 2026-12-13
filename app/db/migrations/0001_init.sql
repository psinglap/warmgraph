-- Warmgraph · initial schema
-- One Postgres schema per product domain. Every tenant table carries workspace_id and is
-- protected by row-level security (policy added at the bottom of this file).
-- Target: Neon Postgres 17+. No extensions needed; uuid v7 is generated in SQL.

create schema if not exists core;
create schema if not exists company;
create schema if not exists research;
create schema if not exists crm;
create schema if not exists signals;
create schema if not exists engage;
create schema if not exists content;
create schema if not exists analytics;
create schema if not exists integrations;
create schema if not exists billing;
create schema if not exists ops;

-- ─────────────────────────────────────────────────────────────── helpers

-- Time-ordered UUID (v7) so primary keys index well and sort by creation.
create or replace function core.uuid_v7() returns uuid language plpgsql volatile as $$
declare
  ts bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  b bytea := uuid_send(gen_random_uuid());   -- 16 random bytes
begin
  b := set_byte(b, 0, ((ts >> 40) & 255)::int);
  b := set_byte(b, 1, ((ts >> 32) & 255)::int);
  b := set_byte(b, 2, ((ts >> 24) & 255)::int);
  b := set_byte(b, 3, ((ts >> 16) & 255)::int);
  b := set_byte(b, 4, ((ts >> 8) & 255)::int);
  b := set_byte(b, 5, (ts & 255)::int);
  b := set_byte(b, 6, (get_byte(b, 6) & 15) | 112);   -- version 7
  b := set_byte(b, 8, (get_byte(b, 8) & 63) | 128);   -- RFC 4122 variant
  return encode(b, 'hex')::uuid;
end $$;

-- Current tenant, set by the API on every request: set_config('app.workspace_id', '<uuid>', true)
create or replace function core.current_workspace() returns uuid language sql stable as $$
  select nullif(current_setting('app.workspace_id', true), '')::uuid
$$;

create or replace function core.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ─────────────────────────────────────────────────────────────── shared enums

create type core.platform as enum ('x','linkedin','reddit','hacker_news','stack_overflow','github','devto','hashnode','youtube','rss','luma','web','email');
create type core.relevance as enum ('high','medium','low');
create type core.conf_level as enum ('V','P','U');
create type core.fact_label as enum ('V','VENDOR','INDEP','COMPETITOR_RUN','UNVERIFIED');
create type core.level as enum ('H','M','L');
create type core.member_role as enum ('owner','admin','member','viewer');
create type core.edition as enum ('managed','byok','selfhost');
create type core.model_mode as enum ('economy','quality');

-- ═════════════════════════════════════════════════════════════ core

create table core.users (
  id uuid primary key default core.uuid_v7(),
  email text not null unique,
  name text,
  avatar_url text,
  email_verified timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Auth.js adapter tables (Google sign-in)
create table core.auth_accounts (
  id uuid primary key default core.uuid_v7(),
  user_id uuid not null references core.users(id) on delete cascade,
  provider text not null,
  provider_account_id text not null,
  type text not null,
  refresh_token text, access_token text, expires_at bigint,
  token_type text, scope text, id_token text, session_state text,
  unique (provider, provider_account_id)
);
create table core.auth_sessions (
  id uuid primary key default core.uuid_v7(),
  session_token text not null unique,
  user_id uuid not null references core.users(id) on delete cascade,
  expires timestamptz not null
);
create table core.auth_verification_tokens (
  identifier text not null,
  token text not null,
  expires timestamptz not null,
  primary key (identifier, token)
);

create table core.workspaces (
  id uuid primary key default core.uuid_v7(),
  name text not null,
  slug text not null unique,
  website_url text,
  domain text,
  timezone text not null default 'UTC',
  edition core.edition not null default 'managed',
  model_mode core.model_mode not null default 'economy',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table core.workspace_members (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  user_id uuid not null references core.users(id) on delete cascade,
  role core.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table core.invitations (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  email text not null,
  role core.member_role not null default 'member',
  token_hash text not null unique,
  invited_by uuid references core.users(id),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);

create table core.api_keys (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  key_hash text not null unique,
  created_by uuid references core.users(id),
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

-- MCP OAuth
create table core.oauth_clients (
  id uuid primary key default core.uuid_v7(),
  client_id text not null unique,
  client_name text,
  redirect_uris text[] not null default '{}',
  created_at timestamptz not null default now()
);
create table core.oauth_grants (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  client_id uuid not null references core.oauth_clients(id) on delete cascade,
  user_id uuid not null references core.users(id) on delete cascade,
  scopes text[] not null default '{}',
  token_hash text not null unique,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create table core.files (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  storage_key text not null,
  mime text,
  bytes bigint,
  sha256 text,
  created_at timestamptz not null default now()
);

create table core.audit_log (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  actor_user_id uuid references core.users(id),
  action text not null,
  entity text not null,
  entity_id uuid,
  at timestamptz not null default now()
);
create index on core.audit_log (workspace_id, at desc);

-- ═════════════════════════════════════════════════════════════ research (part 1: shared lookups used by company)

create table research.industries (               -- global lookup, no tenant
  id uuid primary key default core.uuid_v7(),
  name text not null unique
);

create table research.sources (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  url text not null,
  title text,
  publisher text,
  published_on date,
  retrieved_at timestamptz not null default now(),
  label core.fact_label not null default 'UNVERIFIED',
  unique (workspace_id, url)
);

-- ═════════════════════════════════════════════════════════════ company

create type company.product_type as enum ('dev_infra','b2b_saas','data_ai','hardware_iot','fintech_regulated','consumer');
create type company.competitor_group as enum ('incumbent','direct','cloud','adjacent');
create type company.asset_kind as enum ('blog','doc','repo','video','page');
create type company.brand_asset_kind as enum ('logo_light','logo_dark','color','font');
create type company.playbook_section as enum ('ground','facts','post_elements','hook','proof','images','platform_format','mentions','scheduling','replies');
create type company.rule_origin as enum ('seed','feedback','manual');

create table company.profiles (
  workspace_id uuid primary key references core.workspaces(id) on delete cascade,
  category text,
  product_type company.product_type,
  one_liner text,
  regions text[] not null default '{}',
  cta_email text,
  updated_at timestamptz not null default now()
);

create table company.icp_segments (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  description text,
  size_min int, size_max int,
  funding_stages text[] not null default '{}',
  regions text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table company.icp_segment_industries (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  segment_id uuid not null references company.icp_segments(id) on delete cascade,
  industry_id uuid not null references research.industries(id),
  primary key (segment_id, industry_id)
);
create table company.icp_personas (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  segment_id uuid references company.icp_segments(id) on delete cascade,
  name text not null,
  title_patterns text[] not null default '{}',
  seniority smallint check (seniority between 1 and 5),
  is_technical boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table company.competitors (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  domain text,
  "group" company.competitor_group not null,
  summary text, pricing_model text, strengths text, weaknesses text,
  where_we_win text, where_we_lose text, landmines text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);
create table company.competitor_events (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  competitor_id uuid not null references company.competitors(id) on delete cascade,
  type text not null,
  text text not null,
  url text,
  occurred_on date,
  source_id uuid references research.sources(id),
  created_at timestamptz not null default now()
);

create table company.assets (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind company.asset_kind not null,
  title text not null,
  url text,
  is_live boolean not null default false,
  live_checked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on company.assets (workspace_id, kind);

create table company.brand_assets (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind company.brand_asset_kind not null,
  file_id uuid references core.files(id),
  value text,
  created_at timestamptz not null default now()
);

create table company.social_identities (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,
  handle text not null,
  display_name text,
  mention_urn text,                               -- e.g. urn:li:organization:105594136
  unique (workspace_id, platform, handle)
);

create table company.playbook_rules (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  section company.playbook_section not null,
  platform core.platform,
  position int not null default 0,
  rule text not null,
  good_example text,
  bad_example text,
  origin company.rule_origin not null default 'manual',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on company.playbook_rules (workspace_id, section, position);

create table company.playbook_changes (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  rule_id uuid references company.playbook_rules(id) on delete set null,
  change_text text not null,
  changed_by uuid references core.users(id),
  at timestamptz not null default now()
);

create table company.claims (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  text text not null,
  number text,
  source_id uuid references research.sources(id),
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table company.standard_lines (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  topic text not null,
  text text not null,
  unique (workspace_id, topic)
);

-- ═════════════════════════════════════════════════════════════ research (market map + distribution)

create type research.run_status as enum ('queued','running','done','failed','cancelled');
create type research.metric_direction as enum ('higher','lower');
create type research.pain_fit as enum ('solved','partly','not_fit');
create type research.uc_result as enum ('win','contested','lose');
create type research.uc_tier as enum ('pitch_now','design_partner','after_roadmap','alongside');
create type research.channel_family as enum ('community','social','newsletter','podcast','event','directory','marketplace','media','analyst','creator','answer_engine');
create type research.channel_ownership as enum ('owned','rented','earned','partner');
create type research.channel_holder as enum ('neutral','competitor','us');
create type research.publish_method as enum ('auto','manual','partner');
create type research.channel_pick as enum ('own','rent','earn','none');

create table research.map_runs (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  status research.run_status not null default 'queued',
  triggered_by uuid references core.users(id),
  started_at timestamptz, finished_at timestamptz,
  credits_estimated int, credits_used int,
  created_at timestamptz not null default now()
);

create table research.map_phase_runs (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  run_id uuid not null references research.map_runs(id) on delete cascade,
  phase_no smallint not null check (phase_no between 0 and 18),
  phase_key text not null,
  status research.run_status not null default 'queued',
  search_budget int, searches_used int not null default 0,
  method_note text, gaps_note text,
  counts jsonb not null default '{}',
  error text,
  started_at timestamptz, finished_at timestamptz,
  unique (run_id, phase_no)
);

create table research.raw_pulls (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  phase_run_id uuid references research.map_phase_runs(id) on delete set null,
  provider text not null,
  request_summary text,
  storage_key text not null,
  retrieved_at timestamptz not null default now()
);

create table research.decision_metrics (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  unit text,
  better research.metric_direction not null,
  is_winning_dimension boolean not null default false,
  unique (workspace_id, name)
);

create table research.benchmarks (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  metric_id uuid not null references research.decision_metrics(id) on delete cascade,
  competitor_id uuid references company.competitors(id) on delete cascade,  -- null = the company itself
  value_low numeric, value_high numeric,
  conditions text,
  source_id uuid references research.sources(id),
  created_at timestamptz not null default now()
);

create table research.adoption_metrics (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  competitor_id uuid references company.competitors(id) on delete cascade,  -- null = the company itself
  metric text not null,                           -- github_stars, pypi_downloads, g2_reviews, …
  value numeric not null,
  period_start date, period_end date,
  source_id uuid references research.sources(id),
  created_at timestamptz not null default now()
);

create table research.competitor_industry_heat (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  competitor_id uuid not null references company.competitors(id) on delete cascade,
  industry_id uuid not null references research.industries(id),
  level core.level not null,
  logo_count int,
  region text,
  primary key (competitor_id, industry_id)
);

create table research.pains (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  key text not null,
  name text not null,
  fit research.pain_fit not null,
  fit_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);
create table research.pain_counts (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  pain_id uuid not null references research.pains(id) on delete cascade,
  source text not null,                           -- github, stack_overflow, hacker_news, reddit, reviews …
  year smallint not null,
  count int not null,
  engagement int,
  primary key (pain_id, source, year)
);
create table research.pain_exemplars (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  pain_id uuid not null references research.pains(id) on delete cascade,
  url text not null,
  quote text,
  author text,
  posted_on date,
  source text
);
create table research.pain_fixes (
  pain_id uuid primary key references research.pains(id) on delete cascade,
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  our_answer text,
  proof_to_build text,
  where_to_engage text
);

create table research.use_cases (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  key text not null,
  name text not null,
  job text,
  axis_x_value numeric, axis_y_value numeric,
  result research.uc_result not null,
  tier research.uc_tier not null,
  needs_feature text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, key)
);
create table research.use_case_industries (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  use_case_id uuid not null references research.use_cases(id) on delete cascade,
  industry_id uuid not null references research.industries(id),
  primary key (use_case_id, industry_id)
);

create table research.distribution_channels (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  family research.channel_family not null,
  name text not null,
  url text,
  platform core.platform,
  audience_size bigint,
  audience_source_id uuid references research.sources(id),
  region text,
  relevance core.level,
  ownership research.channel_ownership,
  held_by research.channel_holder not null default 'neutral',
  competitor_id uuid references company.competitors(id) on delete set null,
  rules_text text not null default 'not found',  -- self-promo / disclosure rules are mandatory
  disclosure_required boolean not null default false,
  best_format text, cadence text, cost_note text,
  publish_method research.publish_method,
  pick research.channel_pick not null default 'none',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on research.distribution_channels (workspace_id, family);
create table research.channel_pains (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  channel_id uuid not null references research.distribution_channels(id) on delete cascade,
  pain_id uuid not null references research.pains(id) on delete cascade,
  primary key (channel_id, pain_id)
);
create table research.channel_use_cases (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  channel_id uuid not null references research.distribution_channels(id) on delete cascade,
  use_case_id uuid not null references research.use_cases(id) on delete cascade,
  primary key (channel_id, use_case_id)
);

create table research.growth_plays (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  audience text, asset text,
  channel_id uuid references research.distribution_channels(id) on delete set null,
  metric text
);

create table research.report_shares (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  run_id uuid references research.map_runs(id) on delete set null,
  token_hash text not null unique,
  sections text[] not null default '{}',
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

-- ═════════════════════════════════════════════════════════════ crm (accounts, people, timeline)

create type crm.account_stage as enum ('to_reach','reached','replied','meeting','not_now');
create type crm.record_origin as enum ('map','signal','event','gmail','manual');
create type crm.person_type as enum ('leader','engineer','contributor','builder','alumni','voice','attendee');
create type crm.email_status as enum ('unknown','verified','unverified','catch_all','invalid','bounced');
create type crm.activity_type as enum ('email_in','email_out','linkedin_note','public_reply','event_attended','meeting','note','signal','post_engaged','stage_change');

create table crm.accounts (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  domain text,
  country text,
  industry_id uuid references research.industries(id),
  priority smallint check (priority between 1 and 3),
  stage crm.account_stage not null default 'to_reach',
  owner_user_id uuid references core.users(id),
  stack_text text,
  stack_source_id uuid references research.sources(id),
  pitch text,
  ai_summary text,
  next_step text,
  next_step_due date,
  last_touch_at timestamptz,
  origin crm.record_origin not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, domain)
);
create index on crm.accounts (workspace_id, stage, priority);

create table crm.account_aliases (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  account_id uuid not null references crm.accounts(id) on delete cascade,
  alias text not null,
  primary key (account_id, alias)
);
create index on crm.account_aliases (workspace_id, lower(alias));

create table crm.account_use_cases (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  account_id uuid not null references crm.accounts(id) on delete cascade,
  use_case_id uuid not null references research.use_cases(id) on delete cascade,
  primary key (account_id, use_case_id)
);

create table crm.people (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  account_id uuid references crm.accounts(id) on delete set null,
  full_name text not null,
  title text,
  seniority smallint check (seniority between 1 and 5),
  is_technical boolean,
  person_type crm.person_type,
  leader_conf core.conf_level,
  email text,
  email_status crm.email_status not null default 'unknown',
  linkedin_url text,
  github_login text,
  x_handle text,
  site text,
  location text,
  followers int,
  topic text,
  origin crm.record_origin not null default 'manual',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, linkedin_url),
  unique (workspace_id, email)
);
create index on crm.people (workspace_id, account_id);

create table crm.network_imports (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  member_user_id uuid not null references core.users(id),
  file_id uuid references core.files(id),
  rows int,
  imported_at timestamptz not null default now()
);
create table crm.network_connections (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  member_user_id uuid not null references core.users(id),
  person_id uuid not null references crm.people(id) on delete cascade,
  connected_on date,
  import_id uuid references crm.network_imports(id) on delete set null,
  unique (member_user_id, person_id)
);

create table crm.do_not_contact (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  email text,
  domain text,
  reason text,
  created_at timestamptz not null default now(),
  check (email is not null or domain is not null)
);
create unique index on crm.do_not_contact (workspace_id, lower(email)) where email is not null;
create unique index on crm.do_not_contact (workspace_id, lower(domain)) where domain is not null;

-- email tables reference integrations.connections, created below; FKs added after.
create table crm.email_threads (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  connection_id uuid not null,
  gmail_thread_id text not null,
  account_id uuid references crm.accounts(id) on delete set null,
  person_id uuid references crm.people(id) on delete set null,
  subject text,
  last_message_at timestamptz,
  ai_summary text,
  unique (connection_id, gmail_thread_id)
);
create table crm.email_messages (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  thread_id uuid not null references crm.email_threads(id) on delete cascade,
  gmail_message_id text not null,
  direction text not null check (direction in ('in','out')),
  from_addr text,
  to_addrs text[] not null default '{}',
  sent_at timestamptz,
  snippet text,
  bounced boolean not null default false,
  unique (thread_id, gmail_message_id)
);

create table crm.activities (                       -- the one account timeline
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  account_id uuid references crm.accounts(id) on delete cascade,
  person_id uuid references crm.people(id) on delete set null,
  type crm.activity_type not null,
  occurred_at timestamptz not null,
  actor_user_id uuid references core.users(id),
  summary text,
  url text,
  ref_table text,                                   -- e.g. 'signals.signals', 'engage.messages'
  ref_id uuid,
  created_at timestamptz not null default now(),
  check (account_id is not null or person_id is not null)
);
create index on crm.activities (workspace_id, account_id, occurred_at desc);

-- ═════════════════════════════════════════════════════════════ signals (identify)

create type signals.tag_group as enum ('us','pain','switching','use_case','tech','moment');
create type signals.term_strength as enum ('strong','context');
create type signals.watch_kind as enum ('own','competitor','account','creator');
create type signals.source_status as enum ('ok','failed','skipped');
create type signals.gate_result as enum ('kept','rejected');
create type signals.signal_kind as enum ('conversation','account_event','watch_post','reply_to_us');
create type signals.signal_type as enum ('job_post','funding','news','eng_blog','talk','migration','github_issue','mention','launch','pricing','outage','event');
create type signals.suggested_action as enum ('reply','quote','like','answer','skip');
create type signals.signal_status as enum ('new','drafted','engaged','skipped');

create table signals.tags (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  "group" signals.tag_group not null,
  priority core.relevance not null default 'medium',
  honest_only boolean not null default false,       -- product can't do this yet: help, never pitch
  active boolean not null default true,
  asset_id uuid references company.assets(id) on delete set null,
  origin_pain_id uuid references research.pains(id) on delete set null,
  origin_competitor_id uuid references company.competitors(id) on delete set null,
  origin_use_case_id uuid references research.use_cases(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, name)
);
create table signals.tag_phrases (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  phrase text not null,
  exact boolean not null default true,
  unique (tag_id, phrase)
);
create table signals.tag_excludes (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  term text not null,
  primary key (tag_id, term)
);
create table signals.tag_platforms (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  platform core.platform not null,
  primary key (tag_id, platform)
);
create table signals.category_terms (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  term text not null,
  strength signals.term_strength not null,
  unique (workspace_id, term)
);

create table signals.watch_targets (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  platform core.platform not null,                  -- x, linkedin, rss, …
  url_or_handle text not null,
  kind signals.watch_kind not null,
  competitor_id uuid references company.competitors(id) on delete cascade,
  account_id uuid references crm.accounts(id) on delete cascade,
  posts_per_check smallint not null default 3,
  active boolean not null default true,
  unique (workspace_id, platform, url_or_handle)
);

create table signals.runs (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status research.run_status not null default 'running',
  tags_searched int, phrases_searched int,
  candidates int, kept int, rejected int
);
create table signals.run_sources (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  run_id uuid not null references signals.runs(id) on delete cascade,
  platform core.platform not null,
  status signals.source_status not null,
  candidates int not null default 0,
  kept int not null default 0,
  error text,
  primary key (run_id, platform)
);
create table signals.candidates (                   -- audit trail, pruned after 30 days
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  run_id uuid not null references signals.runs(id) on delete cascade,
  platform core.platform not null,
  link text not null,
  raw_storage_key text,
  gate signals.gate_result not null,
  reject_reason text,
  created_at timestamptz not null default now()
);

-- signals.signals references content.posts (our_post_id); FK added after content is created.
create table signals.signals (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind signals.signal_kind not null default 'conversation',
  platform core.platform not null,
  signal_type signals.signal_type,
  title text not null,
  excerpt text,
  link text not null,
  link_hash text generated always as (md5(lower(rtrim(link, '/')))) stored,
  author_name text, author_handle text, author_followers int,
  person_id uuid references crm.people(id) on delete set null,
  account_id uuid references crm.accounts(id) on delete set null,
  competitor_id uuid references company.competitors(id) on delete set null,
  our_post_id uuid,
  score int, comments int, views int,
  engagement_text text,
  posted_at timestamptz,
  found_at timestamptz not null default now(),
  relevance core.relevance not null default 'medium',
  why text,
  suggested_action signals.suggested_action,
  status signals.signal_status not null default 'new',
  engaged_on date,
  engaged_by uuid references core.users(id),
  expires_at timestamptz,
  run_id uuid references signals.runs(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, link_hash)
);
create index on signals.signals (workspace_id, status, relevance, found_at desc);
create index on signals.signals (workspace_id, platform, found_at desc);
create index on signals.signals (workspace_id, account_id) where account_id is not null;

create table signals.signal_tags (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  signal_id uuid not null references signals.signals(id) on delete cascade,
  tag_id uuid not null references signals.tags(id) on delete cascade,
  matched_phrase text,
  primary key (signal_id, tag_id)
);

-- ═════════════════════════════════════════════════════════════ engage (react)

create type engage.message_purpose as enum ('signal_reply','outreach','follow_up','event_followup');
create type engage.message_channel as enum ('email','linkedin_note','linkedin_comment','x_reply','reddit_comment','hn_comment','so_answer','github_comment','devto_comment','youtube_comment');
create type engage.message_status as enum ('draft','approved','sent','skipped','failed');
create type engage.fact_kind as enum ('signal','claim','asset','activity','pain','use_case');
create type engage.event_source as enum ('luma','conference','meetup');
create type engage.attendee_status as enum ('queued','profiled','enriched','judged','rejected');

create table engage.messages (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  purpose engage.message_purpose not null,
  channel engage.message_channel not null,
  signal_id uuid references signals.signals(id) on delete set null,
  account_id uuid references crm.accounts(id) on delete set null,
  person_id uuid references crm.people(id) on delete set null,
  subject text,
  body text not null,
  our_link_asset_id uuid references company.assets(id) on delete set null,
  status engage.message_status not null default 'draft',
  recommended_reason text,                          -- why this channel
  model text,
  created_by uuid references core.users(id),        -- null = written by AI
  sent_at timestamptz,
  external_url text,
  gmail_thread_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on engage.messages (workspace_id, status, created_at desc);
create index on engage.messages (workspace_id, signal_id);
create index on engage.messages (workspace_id, account_id);

create table engage.message_facts (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  message_id uuid not null references engage.messages(id) on delete cascade,
  fact_kind engage.fact_kind not null,
  ref_id uuid not null,
  primary key (message_id, fact_kind, ref_id)
);
create table engage.message_versions (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  message_id uuid not null references engage.messages(id) on delete cascade,
  body text not null,
  edited_by uuid references core.users(id),
  at timestamptz not null default now()
);

create table engage.events (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  source engage.event_source not null,
  url text not null,
  name text not null,
  starts_at timestamptz,
  city text,
  is_free boolean,
  is_professional boolean,
  registration_status text,
  guest_list_visible boolean,
  guest_count int,
  scanned_at timestamptz,
  channel_id uuid references research.distribution_channels(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, url)
);
create table engage.event_attendees (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  event_id uuid not null references engage.events(id) on delete cascade,
  person_id uuid not null references crm.people(id) on delete cascade,
  status engage.attendee_status not null default 'queued',
  icp_score smallint check (icp_score between 0 and 10),
  icp_reason text,
  priority smallint,
  lease_expires_at timestamptz,
  primary key (event_id, person_id)
);
create table engage.registration_answers (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  question_key text not null,
  answer text not null,
  primary key (workspace_id, question_key)
);

-- ═════════════════════════════════════════════════════════════ content (publish)

create type content.asset_type as enum ('post','blog','doc','code','video');
create type content.post_status as enum ('idea','draft','in_review','changes_needed','ready','scheduled','published','failed');
create type content.source_kind as enum ('pain','use_case','signal','asset','manual');
create type content.review_decision as enum ('approve','request_changes','comment');

create table content.series (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  name text not null,
  unique (workspace_id, name)
);

create table content.posts (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  title text not null,
  platform core.platform not null,
  asset_type content.asset_type not null default 'post',
  status content.post_status not null default 'draft',
  body text not null default '',
  target text,                                      -- subreddit, dev.to series, …
  social_identity_id uuid references company.social_identities(id) on delete set null,
  gate_asset_id uuid references company.assets(id) on delete set null,
  canonical_url text,
  due_date date,
  publish_at timestamptz,
  published_at timestamptz,
  live_url text,
  external_id text,
  series_id uuid references content.series(id) on delete set null,
  source_kind content.source_kind not null default 'manual',
  source_ref_id uuid,
  notes text,
  owner_user_id uuid references core.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on content.posts (workspace_id, status, publish_at);
create index on content.posts (workspace_id, platform, status);

create table content.post_media (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  post_id uuid not null references content.posts(id) on delete cascade,
  file_id uuid not null references core.files(id),
  kind text not null default 'image',
  position smallint not null default 0,
  alt_text text
);
create table content.post_reviews (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  post_id uuid not null references content.posts(id) on delete cascade,
  reviewer_user_id uuid references core.users(id),
  decision content.review_decision not null,
  comment text,
  at timestamptz not null default now()
);
create table content.post_versions (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  post_id uuid not null references content.posts(id) on delete cascade,
  body text not null,
  edited_by uuid references core.users(id),
  at timestamptz not null default now()
);
create table content.publish_attempts (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  post_id uuid not null references content.posts(id) on delete cascade,
  connector text not null,
  attempted_at timestamptz not null default now(),
  status text not null check (status in ('ok','failed','skipped')),
  error text
);

-- Go-live gate: computed, never stored.
create view content.post_gate with (security_invoker = true) as
select p.workspace_id, p.id as post_id,
       case when p.gate_asset_id is null or a.is_live then '✅ clear'
            else '⛔ waiting on ' || coalesce(a.title, 'linked asset') end as gate,
       (p.gate_asset_id is null or coalesce(a.is_live, false)) as is_clear
from content.posts p
left join company.assets a on a.id = p.gate_asset_id;

alter table signals.signals
  add constraint signals_our_post_fk foreign key (our_post_id) references content.posts(id) on delete set null;

-- ═════════════════════════════════════════════════════════════ analytics (measure)

create type analytics.digest_kind as enum ('morning','signals','live_today');
create type analytics.digest_status as enum ('preview','sent','failed');

create table analytics.post_metrics_daily (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  post_id uuid not null references content.posts(id) on delete cascade,
  date date not null,
  impressions int not null default 0,
  reactions int not null default 0,
  comments int not null default 0,
  shares int not null default 0,
  clicks int not null default 0,
  views int not null default 0,
  avg_time_s int,
  stars int, forks int,
  primary key (post_id, date)
);
create index on analytics.post_metrics_daily (workspace_id, date);

create table analytics.asset_metrics_daily (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  asset_id uuid not null references company.assets(id) on delete cascade,
  date date not null,
  views int, users int, avg_time_s int, stars int, forks int,
  primary key (asset_id, date)
);
create table analytics.site_metrics_daily (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  date date not null,
  page_views int not null default 0,
  users int not null default 0,
  primary key (workspace_id, date)
);

-- Replaces the Notion "📈 Engagement Log": totals per platform per day, with change since the previous day.
create view analytics.platform_daily with (security_invoker = true) as
with t as (
  select m.workspace_id, m.date, p.platform,
         count(*) as live_posts,
         sum(m.impressions) as impressions, sum(m.reactions) as reactions,
         sum(m.comments) as comments, sum(m.shares) as shares, sum(m.clicks) as clicks
  from analytics.post_metrics_daily m
  join content.posts p on p.id = m.post_id
  group by 1, 2, 3
)
select t.*,
  greatest(impressions - lag(impressions) over w, 0) as d_impressions,
  greatest(reactions   - lag(reactions)   over w, 0) as d_reactions,
  greatest(comments    - lag(comments)    over w, 0) as d_comments,
  greatest(shares      - lag(shares)      over w, 0) as d_shares,
  greatest(clicks      - lag(clicks)      over w, 0) as d_clicks
from t
window w as (partition by workspace_id, platform order by date);

create table analytics.digests (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  kind analytics.digest_kind not null,
  date date not null,
  text text not null,
  image_file_id uuid references core.files(id),
  slack_channel_id text,
  slack_ts text,
  status analytics.digest_status not null default 'preview',
  created_at timestamptz not null default now(),
  unique (workspace_id, kind, date)                 -- once per day
);

-- ═════════════════════════════════════════════════════════════ integrations

create type integrations.provider as enum ('gmail','slack','composio','linkedin_page','x','reddit','devto','hashnode','youtube','ga4','github','apollo','bright_data','apify','anthropic','openrouter','groq','cerebras','notion_import');
create type integrations.connection_status as enum ('active','expired','revoked','error');
create type integrations.digest_purpose as enum ('morning','signals','live_today');
create type integrations.task_kind as enum ('x_search','linkedin_search','watch_scrape','luma_sync','luma_register','luma_guests','linkedin_profile');
create type integrations.task_status as enum ('queued','leased','done','failed');

create table integrations.connections (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  provider integrations.provider not null,
  label text,
  external_account_id text,
  status integrations.connection_status not null default 'active',
  scopes text[] not null default '{}',
  secret_encrypted bytea,                           -- Fernet; never returned to the client
  is_byok boolean not null default false,
  connected_by uuid references core.users(id),
  last_ok_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, provider, external_account_id)
);

alter table crm.email_threads
  add constraint email_threads_connection_fk foreign key (connection_id) references integrations.connections(id) on delete cascade;

create table integrations.slack_destinations (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  connection_id uuid not null references integrations.connections(id) on delete cascade,
  purpose integrations.digest_purpose not null,
  channel_id text not null,
  channel_name text,
  unique (workspace_id, purpose)
);

create table integrations.gmail_sync_state (
  connection_id uuid primary key references integrations.connections(id) on delete cascade,
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  history_id text,
  last_synced_at timestamptz
);

create table integrations.devices (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  user_id uuid not null references core.users(id) on delete cascade,
  pairing_code_hash text not null unique,
  version text,
  last_heartbeat_at timestamptz,
  luma_ok boolean, linkedin_ok boolean, x_ok boolean,
  created_at timestamptz not null default now()
);

create table integrations.browser_tasks (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  device_id uuid references integrations.devices(id) on delete set null,
  kind integrations.task_kind not null,
  payload jsonb not null default '{}',
  status integrations.task_status not null default 'queued',
  lease_expires_at timestamptz,
  attempts smallint not null default 0,
  result_storage_key text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on integrations.browser_tasks (workspace_id, status, created_at);

-- ═════════════════════════════════════════════════════════════ billing

create type billing.subscription_status as enum ('trialing','active','past_due','canceled');
create type billing.ledger_reason as enum ('grant','topup','usage','refund','expiry');

create table billing.plans (                          -- global
  id uuid primary key default core.uuid_v7(),
  code text not null unique,
  edition core.edition not null,
  monthly_fee_cents int,
  one_time_fee_cents int,
  included_credits int not null default 0,
  limits jsonb not null default '{}'
);
create table billing.price_book (                     -- global
  action_key text primary key,                       -- signal_scan, draft, enrichment, map_phase, publish, provider_call
  credits numeric(10,2) not null,
  description text
);
create table billing.subscriptions (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  plan_id uuid not null references billing.plans(id),
  stripe_customer_id text,
  stripe_subscription_id text unique,
  status billing.subscription_status not null,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table billing.licenses (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  plan_id uuid not null references billing.plans(id),
  stripe_payment_id text unique,
  purchased_at timestamptz not null default now(),
  updates_until date
);

-- ═════════════════════════════════════════════════════════════ ops

create type ops.job_kind as enum ('signals_daily','stats_daily','posting','live_today','gmail_sync','outreach_daily','map_phase','asset_check');

create table ops.schedules (
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  job ops.job_kind not null,
  cron text not null,
  timezone text not null default 'UTC',
  enabled boolean not null default true,
  primary key (workspace_id, job)
);

create table ops.job_runs (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  job ops.job_kind not null,
  scheduled_for timestamptz,
  started_at timestamptz, finished_at timestamptz,
  status research.run_status not null default 'queued',
  summary text,
  error text
);
create index on ops.job_runs (workspace_id, job, started_at desc);

create table ops.model_routes (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid references core.workspaces(id) on delete cascade,  -- null = platform default
  task text not null,
  mode core.model_mode not null,
  provider text not null,
  model text not null,
  priority smallint not null default 0,
  unique nulls not distinct (workspace_id, task, mode, priority)
);

create table ops.usage_events (
  id uuid not null default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  job_run_id uuid,
  task text not null,
  provider text not null,
  model text not null,
  input_tokens int not null default 0,
  cached_tokens int not null default 0,
  output_tokens int not null default 0,
  cost_usd numeric(12,6) not null default 0,
  is_byok boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (id, created_at)
) partition by range (created_at);
create table ops.usage_events_default partition of ops.usage_events default;
create index on ops.usage_events (workspace_id, created_at);

create table ops.provider_calls (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  job_run_id uuid references ops.job_runs(id) on delete set null,
  provider text not null,
  endpoint text,
  units numeric not null default 1,
  cost_usd numeric(12,6) not null default 0,
  is_byok boolean not null default false,
  created_at timestamptz not null default now()
);

create table billing.credit_ledger (
  id uuid primary key default core.uuid_v7(),
  workspace_id uuid not null references core.workspaces(id) on delete cascade,
  delta numeric(12,2) not null,
  reason billing.ledger_reason not null,
  action_key text references billing.price_book(action_key),
  usage_ref uuid,                                   -- ops.usage_events.id or ops.provider_calls.id
  balance_after numeric(12,2) not null,
  created_at timestamptz not null default now()
);
create index on billing.credit_ledger (workspace_id, created_at desc);

-- ═════════════════════════════════════════════════════════════ row-level security + updated_at triggers

do $$
declare r record;
begin
  for r in
    select c.table_schema, c.table_name
    from information_schema.columns c
    join information_schema.tables t using (table_schema, table_name)
    where c.column_name = 'workspace_id'
      and t.table_type = 'BASE TABLE'
      and c.table_schema in ('core','company','research','crm','signals','engage','content','analytics','integrations','billing','ops')
  loop
    execute format('alter table %I.%I enable row level security', r.table_schema, r.table_name);
    execute format('alter table %I.%I force row level security', r.table_schema, r.table_name);
    execute format(
      'create policy tenant_isolation on %I.%I using (workspace_id = core.current_workspace()) with check (workspace_id = core.current_workspace())',
      r.table_schema, r.table_name);
  end loop;

  for r in
    select table_schema, table_name from information_schema.columns
    where column_name = 'updated_at'
      and table_schema in ('core','company','research','crm','signals','engage','content','analytics','integrations','billing','ops')
      and table_name not in (select table_name from information_schema.views)
  loop
    execute format('create trigger touch_updated_at before update on %I.%I for each row execute function core.touch_updated_at()',
                   r.table_schema, r.table_name);
  end loop;
end $$;

-- core.workspaces is keyed by id, not workspace_id: members may only see their own workspace.
alter table core.workspaces enable row level security;
alter table core.workspaces force row level security;
create policy tenant_isolation on core.workspaces using (id = core.current_workspace());
