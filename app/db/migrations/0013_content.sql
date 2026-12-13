-- Content hub, part 2: one card per channel (Blog and Docs share the 'web' platform), who approved a post
-- (enforces the publish_post approval policy), link checks, image alt text, and default schedules for the
-- two content jobs (threads_daily, golive_check) in every existing workspace. Customer-agnostic.

-- ─────────────────────────────────────────────── platform cards keyed by channel, not platform
alter table content.platform_settings add column if not exists card text;
update content.platform_settings set card = platform::text where card is null;
alter table content.platform_settings alter column card set not null;
alter table content.platform_settings drop constraint if exists platform_settings_pkey;
alter table content.platform_settings add primary key (workspace_id, card);
alter table content.platform_settings
  add constraint platform_settings_card_check
  check (card in ('blog','docs','github','x','linkedin','reddit','hacker_news','stack_overflow','devto','youtube'));

-- ─────────────────────────────────────────────── posts: approval, link check, alt text
alter table content.posts
  add column if not exists approved_by uuid references core.users(id),
  add column if not exists approved_at timestamptz,
  add column if not exists image_alt text,
  add column if not exists link_ok boolean,
  add column if not exists link_status int,
  add column if not exists link_checked_at timestamptz;

-- Posts a person already moved to ready/scheduled/published count as approved; API-key drafts do not.
update content.posts p set approved_at = p.updated_at, approved_by = p.owner_user_id
where p.status in ('ready','scheduled','published') and p.approved_at is null
  and (p.created_via <> 'mcp' or exists (select 1 from content.post_reviews r
                                         where r.post_id = p.id and r.decision = 'approve' and r.reviewer_user_id is not null));

-- ─────────────────────────────────────────────── topics: when links were last checked
alter table content.topics add column if not exists links_checked_at timestamptz;

-- ─────────────────────────────────────────────── default schedules for the content jobs
insert into ops.schedules (workspace_id, job, cron, timezone)
select w.id, j.job::ops.job_kind, j.cron, coalesce(w.timezone, 'UTC')
from core.workspaces w cross join (values ('threads_daily', '15 7 * * *'), ('golive_check', '45 */3 * * *')) j(job, cron)
on conflict (workspace_id, job) do nothing;
