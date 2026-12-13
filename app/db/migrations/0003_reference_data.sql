-- Shared reference data: industries, plans, credit prices, default model routes.

insert into research.industries (name) values
  ('Fintech'),('Payments'),('Banking'),('Insurance'),('Capital markets'),('Crypto'),
  ('E-commerce'),('Retail'),('Food delivery'),('Logistics'),('Mobility'),('Travel'),
  ('Media & streaming'),('Ad tech'),('Gaming'),('Sports & fantasy'),
  ('SaaS'),('Observability'),('Developer tools'),('Data infrastructure'),('AI-native'),('Cybersecurity'),
  ('Telecom'),('IoT & edge'),('Automotive'),('Energy'),('Healthcare'),('Education'),('Government'),('Other')
on conflict (name) do nothing;

insert into billing.plans (code, edition, monthly_fee_cents, one_time_fee_cents, included_credits, limits) values
  ('starter',  'managed', 9900,  null,   2000,  '{"seats":3,"tags":40,"accounts":500,"signal_runs_per_day":1}'),
  ('growth',   'managed', 29900, null,   8000,  '{"seats":10,"tags":150,"accounts":5000,"signal_runs_per_day":3}'),
  ('byok',     'byok',    null,  149900, 0,     '{"seats":10,"tags":150,"accounts":5000,"signal_runs_per_day":2,"updates_months":12}'),
  ('selfhost', 'selfhost',null,  299900, 0,     '{"seats":null,"updates_months":12}')
on conflict (code) do nothing;

insert into billing.price_book (action_key, credits, description) values
  ('signal_scan',   10,  'One daily scan across all active tags and platforms'),
  ('signal_check',  0.5, 'AI quality check of one candidate'),
  ('draft',         2,   'One AI-written reply, outreach message or post'),
  ('account_brief', 3,   'AI summary and next step for one account'),
  ('enrichment',    5,   'Find a verified work email (data provider)'),
  ('map_phase',     150, 'One market-map phase'),
  ('publish',       0,   'Publishing an approved post'),
  ('provider_call', 1,   'One paid data-provider read (e.g. watchlist post)')
on conflict (action_key) do nothing;

-- Default model routes (workspace_id null = platform default). Lower priority runs first; next is the fallback.
insert into ops.model_routes (workspace_id, task, mode, provider, model, priority) values
  (null, 'classify', 'economy', 'anthropic', 'claude-haiku-5-5', 0),
  (null, 'classify', 'economy', 'cerebras',  'gpt-oss-120b',    1),
  (null, 'classify', 'quality', 'anthropic', 'claude-haiku-5-5', 0),
  (null, 'draft',    'economy', 'anthropic', 'claude-haiku-5-5', 0),
  (null, 'draft',    'economy', 'cerebras',  'gpt-oss-120b',    1),
  (null, 'draft',    'quality', 'anthropic', 'claude-sonnet-5-5', 0),
  (null, 'long',     'economy', 'anthropic', 'claude-sonnet-5-5', 0),
  (null, 'long',     'quality', 'anthropic', 'claude-sonnet-5-5', 0),
  (null, 'research', 'economy', 'anthropic', 'claude-sonnet-5-5', 0),
  (null, 'research', 'quality', 'anthropic', 'claude-opus-5-5',   0)
on conflict do nothing;
