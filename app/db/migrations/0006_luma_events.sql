-- Luma ids needed to read guest lists, and an end time to know when an event is over.
alter table engage.events
  add column external_id text,
  add column ticket_key text,
  add column ends_at timestamptz,
  add column is_virtual boolean;
create unique index on engage.events (workspace_id, external_id) where external_id is not null;
alter table engage.event_attendees add column judged_at timestamptz;
