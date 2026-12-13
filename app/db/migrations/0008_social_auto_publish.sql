-- LinkedIn page and X publishing through Composio is opt-in per identity, so turning on a connection
-- never publishes queued posts by surprise.
alter table company.social_identities add column auto_publish boolean not null default false;
