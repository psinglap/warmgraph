"""Content hub: platform cards, problems & use cases (topics) and problem threads."""

from __future__ import annotations

from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ...auth import Context, Ctx
from ...content import threads as th
from ...content.hub import CARD_KEYS, CARD_SQL, CARDS, ensure_defaults, platform_cards
from ...content.links import fill_markers, open_markers
from ...content.topics import STAGES, sync_topics, update_topic
from ...db import fetch, fetch_one, scalar, tenant

router = APIRouter(tags=["content hub"])

METHODS = Literal["auto", "one_click", "manual", "website"]
STAGE = Literal["draft", "ready_for_content", "content_in_progress", "in_review", "ready_to_go_live", "live"]
THREAD_STATUS = Literal["waiting_for_blog", "to_review", "changes_needed", "approved", "posted", "skipped"]


# ─────────────────────────────────────────────────────────── platform cards

@router.get("/hub/platforms")
async def get_platforms(c: Ctx = Context):
    """One card per channel with live totals and its publishing settings."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        await ensure_defaults(conn, c.workspace_id)
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await platform_cards(conn)


class PlatformPatch(BaseModel):
    enabled: bool | None = None
    publish_method: METHODS | None = None
    position: int | None = None


@router.patch("/hub/platforms/{card}")
async def set_platform(card: str, p: PlatformPatch, c: Ctx = Context):
    c.need("draft")
    if card not in CARD_KEYS:
        raise HTTPException(404, "Unknown channel")
    fields = p.model_dump(exclude_unset=True, exclude_none=True)
    async with tenant(c.workspace_id, c.user_id) as conn:
        await ensure_defaults(conn, c.workspace_id)
        if fields:
            await conn.execute(f"update content.platform_settings set {', '.join(f'{k} = %s' for k in fields)} where card = %s",
                               (*fields.values(), card))
        return next(x for x in await platform_cards(conn) if x["card"] == card)


@router.get("/hub/platforms/{card}/dashboard")
async def platform_dashboard(card: str, c: Ctx = Context, days: int = 30):
    """One channel's page: its card totals, a daily series for the last `days` days, the connected accounts,
    format rules, posts waiting on a link, the problems & use cases with their blog / doc / code links, and every post."""
    from .content import POST_SQL, decorate
    if card not in CARD_KEYS:
        raise HTTPException(404, "Unknown channel")
    days = min(max(days, 7), 90)
    meta = next(x for x in CARDS if x["card"] == card)
    async with tenant(c.workspace_id, c.user_id) as conn:
        await ensure_defaults(conn, c.workspace_id)
    async with tenant(c.workspace_id, c.user_id) as conn:
        summary = next(x for x in await platform_cards(conn) if x["card"] == card)
        series = await fetch(conn, f"""
            with d as (select generate_series(current_date - (%s - 1), current_date, interval '1 day')::date as date),
                 m as (select m.date, sum(m.impressions)::int impressions, sum(m.reactions)::int reactions, sum(m.comments)::int comments,
                              sum(m.shares)::int shares, sum(m.clicks)::int clicks, sum(m.views)::int views,
                              sum(coalesce(m.stars,0))::int stars, sum(coalesce(m.forks,0))::int forks
                       from analytics.post_metrics_daily m join content.posts p on p.id = m.post_id
                       where {CARD_SQL} = %s and m.date > current_date - %s group by 1),
                 pub as (select p.published_at::date as date, count(*)::int published from content.posts p
                         where {CARD_SQL} = %s and p.published_at > current_date - %s group by 1)
            select d.date, coalesce(m.impressions,0) impressions, coalesce(m.reactions,0) reactions, coalesce(m.comments,0) comments,
                   coalesce(m.shares,0) shares, coalesce(m.clicks,0) clicks, coalesce(m.views,0) views, coalesce(m.stars,0) stars,
                   coalesce(m.forks,0) forks, coalesce(pub.published,0) published
            from d left join m on m.date = d.date left join pub on pub.date = d.date order by d.date""",
                             (days, card, days, card, days))
        latest = await fetch_one(conn, f"""
            with l as (select distinct on (post_id) post_id, views, stars, forks from analytics.post_metrics_daily order by post_id, date desc)
            select coalesce(sum(l.views),0)::int views, coalesce(sum(l.stars),0)::int stars, coalesce(sum(l.forks),0)::int forks
            from content.posts p join l on l.post_id = p.id where {CARD_SQL} = %s""", (card,))
        summary.update(latest or {})
        identities = await fetch(conn, """select id, platform::text, handle, display_name, auto_publish from company.social_identities
                                          where platform = %s::core.platform order by handle""", (meta["platform"],))
        rules = await fetch(conn, """select id, rule, section from company.playbook_rules
                                     where active and section = 'platform_format' and platform = %s::core.platform order by position""",
                            ("web" if card in ("blog", "docs") else "devto" if card == "devto" else meta["platform"],))
        link_field = {"blog": "blog", "docs": "doc", "github": "code"}.get(card)
        topics = await fetch(conn, f"""select id, kind::text, title, stage::text, blog_url, blog_live, doc_url, doc_live, code_url, code_live,
                                          (select count(*)::int from content.posts q where q.topic_id = t.id and {CARD_SQL.replace('p.', 'q.')} = %s) posts
                                       from content.topics t
                                       where {f"t.{link_field}_url is not null or " if link_field else ""}
                                             exists (select 1 from content.posts q where q.topic_id = t.id and {CARD_SQL.replace('p.', 'q.')} = %s)
                                       order by t.position, t.title""", (card, card))
        posts = [decorate(r) for r in await fetch(conn, POST_SQL + f""" where {CARD_SQL} = %s
                     order by coalesce(p.publish_at, p.due_date::timestamptz, p.updated_at) desc limit 500""", (card,))]
    return {"card": summary, "series": series, "identities": identities, "rules": rules, "topics": topics, "posts": posts,
            "waiting": [p for p in posts if p["status"] not in ("published", "failed") and not p["is_clear"]]}


@router.get("/hub/needs-you")
async def needs_you(c: Ctx = Context):
    """The content hub's to-do list: posts in review, threads with a draft comment to review, posts waiting on a link."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        posts = await fetch(conn, f"""select p.id, p.title, p.platform::text, p.status::text, {CARD_SQL} as card, p.due_date, p.publish_at,
                                         g.gate, g.is_clear, t.title topic_title, p.updated_at
                                      from content.posts p join content.post_gate g on g.post_id = p.id
                                      left join content.topics t on t.id = p.topic_id
                                      where p.status in ('in_review','changes_needed')
                                         or (p.status not in ('published','failed','idea') and not g.is_clear)
                                      order by p.due_date nulls last, p.updated_at desc limit 200""")
        threads = await fetch(conn, """select h.id, h.platform::text, h.title, h.url, h.status::text, h.last_activity_on,
                                          (select t.title from content.thread_topics x join content.topics t on t.id = x.topic_id
                                           where x.thread_id = h.id order by t.title limit 1) topic_title
                                       from content.threads h where h.status in ('to_review','changes_needed')
                                       order by h.last_activity_on desc nulls last limit 50""")
    return {"in_review": [p for p in posts if p["status"] in ("in_review", "changes_needed")],
            "waiting": [p for p in posts if p["status"] not in ("in_review", "changes_needed") and not p["is_clear"]],
            "threads": threads}


@router.get("/hub/meta")
async def hub_meta(c: Ctx = Context):
    """Choices for the post form: series, social accounts, people, problems & use cases."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        return {
            "series": await fetch(conn, "select id, name from content.series order by name"),
            "identities": await fetch(conn, "select id, platform::text, handle, display_name from company.social_identities order by platform, handle"),
            "members": await fetch(conn, """select u.id, coalesce(u.name, u.email) as name from core.workspace_members m
                                            join core.users u on u.id = m.user_id where m.workspace_id = %s order by 2""", (c.workspace_id,)),
            "topics": await fetch(conn, """select id, kind::text, title, stage::text, blog_url, blog_live, doc_url, doc_live, code_url, code_live
                                           from content.topics order by position, title"""),
        }


# ─────────────────────────────────────────────────────────── problems & use cases

TOPIC_SQL = """select t.id, t.kind::text, t.title, t.stage::text, t.core_message, t.pain_id, t.use_case_id,
  t.blog_url, t.blog_live, t.doc_url, t.doc_live, t.code_url, t.code_live, t.preview_url, t.brief_url, t.owner_user_id,
  t.position, t.links_checked_at, t.updated_at,
  coalesce(p.fit::text, u.tier::text) as fit, coalesce(p.fit_reason, u.job) as fit_note,
  (select count(*)::int from content.thread_topics x where x.topic_id = t.id) threads,
  (select count(*)::int from content.thread_topics x join content.threads h on h.id = x.thread_id
     where x.topic_id = t.id and h.status in ('to_review','changes_needed')) threads_to_review,
  (select count(*)::int from content.posts q where q.topic_id = t.id) posts,
  (select count(*)::int from content.posts q where q.topic_id = t.id and q.status = 'published') posts_live,
  coalesce((select array_agg(distinct q.platform::text) from content.posts q where q.topic_id = t.id), '{}') channels
from content.topics t left join research.pains p on p.id = t.pain_id left join research.use_cases u on u.id = t.use_case_id"""


@router.get("/hub/topics")
async def list_topics(c: Ctx = Context, kind: str | None = None, stage: str | None = None):
    where, params = ["true"], []
    if kind:
        where.append("t.kind = %s::content.topic_kind"); params.append(kind)
    if stage:
        where.append("t.stage = any(%s::content.topic_stage[])"); params.append(stage.split(","))
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, TOPIC_SQL + f" where {' and '.join(where)} order by t.position, t.title", params)


@router.get("/hub/by-problem")
async def by_problem(c: Ctx = Context):
    """Content per problem: for each problem page, its blog / doc / code link state and, per channel, how far its posts
    are (none, draft, in review, scheduled, live). The content hub overview."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        await ensure_defaults(conn, c.workspace_id)
    async with tenant(c.workspace_id, c.user_id) as conn:
        cards = [{k: x[k] for k in ("card", "label", "platform", "enabled")} for x in await platform_cards(conn)]
        rows = await fetch(conn, f"""select t.id, t.title, t.stage::text stage, t.pain_id, p.fit::text fit,
                   t.blog_url, t.blog_live, t.doc_url, t.doc_live, t.code_url, t.code_live, p.blog_title, p.repo_name,
                   (select count(*)::int from research.pain_exemplars e where e.pain_id = t.pain_id) items,
                   coalesce((select json_object_agg(x.card, x.st) from (
                      select {CARD_SQL} card,
                             (array['idea','draft','changes_needed','in_review','ready','scheduled','published'])[max(coalesce(array_position(
                               array['idea','draft','changes_needed','in_review','ready','scheduled','published'], p.status::text), 1))] st
                      from content.posts p where p.topic_id = t.id group by 1) x), '{{}}') posts
                   from content.topics t left join research.pains p on p.id = t.pain_id
                   order by array_position(array['solved','partly','not_fit'], p.fit::text) nulls last, t.position, t.title""")
    return {"cards": cards, "problems": rows}


@router.post("/hub/topics/sync")
async def sync(c: Ctx = Context):
    """Create a page for every solved/partly problem and pitch-now/design-partner use case that has none."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await sync_topics(conn, c.workspace_id)


class TopicIn(BaseModel):
    kind: Literal["problem", "use_case"]
    title: str
    core_message: str | None = None
    stage: STAGE = "draft"


@router.post("/hub/topics")
async def create_topic(t: TopicIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        tid = await scalar(conn, """insert into content.topics (workspace_id, kind, title, core_message, stage, owner_user_id, position)
                                    values (%s,%s,%s,%s,%s,%s,(select coalesce(max(position),0)+1 from content.topics)) returning id""",
                           (c.workspace_id, t.kind, t.title.strip(), t.core_message, t.stage, c.user_id))
        return await fetch_one(conn, TOPIC_SQL + " where t.id = %s", (tid,))


@router.get("/hub/topics/{topic_id}")
async def get_topic(topic_id: UUID, c: Ctx = Context):
    """One problem or use case with its threads and its channel posts."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        t = await fetch_one(conn, TOPIC_SQL + " where t.id = %s", (topic_id,))
        if not t:
            raise HTTPException(404, "Problem or use case not found")
        t["thread_list"] = await fetch(conn, THREAD_SQL + " where exists (select 1 from content.thread_topics x where x.thread_id = h.id and x.topic_id = %s) order by h.last_activity_on desc nulls last", (topic_id,))
        t["post_list"] = await fetch(conn, """select id, title, platform::text, status::text, links_to, post_link, live_url, due_date, publish_at
                                              from content.posts where topic_id = %s order by platform, updated_at desc""", (topic_id,))
    for h in t["thread_list"]:
        _render(h)
    return t


class TopicPatch(BaseModel):
    title: str | None = None
    stage: STAGE | None = None
    core_message: str | None = None
    owner_user_id: UUID | None = None
    position: int | None = None
    blog_url: str | None = None
    doc_url: str | None = None
    code_url: str | None = None
    preview_url: str | None = None
    brief_url: str | None = None
    blog_live: bool | None = None
    doc_live: bool | None = None
    code_live: bool | None = None


@router.patch("/hub/topics/{topic_id}")
async def patch_topic(topic_id: UUID, p: TopicPatch, c: Ctx = Context):
    """Edit a page. Link changes reach every connected post and thread draft at once."""
    c.need("draft")
    fields = p.model_dump(exclude_unset=True)
    async with tenant(c.workspace_id, c.user_id) as conn:
        before = await scalar(conn, "select stage::text from content.topics where id = %s", (topic_id,))
        res = await update_topic(conn, topic_id, fields)
        if not res:
            raise HTTPException(404, "Problem or use case not found")
        topic = await fetch_one(conn, TOPIC_SQL + " where t.id = %s", (topic_id,))
    reached = before and STAGES.index(before) < STAGES.index("content_in_progress") <= STAGES.index(res["topic"]["stage"])
    drafts = None
    if reached:                                    # the skill writes comment drafts when content starts
        drafts = await th.write_drafts(c.workspace_id, topic_id, c.user_id)
    return {"topic": topic, "changed": res["changed"], "drafts": drafts}


@router.delete("/hub/topics/{topic_id}")
async def delete_topic(topic_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from content.topics where id = %s", (topic_id,))
    return {"deleted": True}


@router.post("/hub/topics/{topic_id}/find-threads")
async def find_threads(topic_id: UUID, c: Ctx = Context):
    """Backfill: the map's example issues plus a fresh search (GitHub, Stack Overflow, Hacker News, Reddit)."""
    c.need("draft")
    res = await th.backfill(c.workspace_id, topic_id, c.user_id)
    if res.get("error"):
        raise HTTPException(404, res["error"])
    return res


@router.post("/hub/topics/{topic_id}/write-drafts")
async def write_drafts(topic_id: UUID, c: Ctx = Context):
    c.need("draft")
    res = await th.write_drafts(c.workspace_id, topic_id, c.user_id)
    if res.get("error") and "model" in res["error"]:
        raise HTTPException(409, res["error"])
    return res


# ─────────────────────────────────────────────────────────── problem threads

THREAD_SQL = """select h.id, h.platform::text, h.title, h.url, h.place, h.opened_on, h.last_activity_on, h.status::text,
  h.source::text, h.signal_id, h.account_id, ac.name account_name, h.competitor_owned, h.why_it_fits, h.draft_comment,
  h.comment_url, h.updated_at,
  coalesce((select json_agg(json_build_object('id', t.id, 'title', t.title, 'kind', t.kind, 'stage', t.stage,
                                              'blog_url', t.blog_url, 'blog_live', t.blog_live, 'code_url', t.code_url,
                                              'code_live', t.code_live, 'doc_url', t.doc_url, 'doc_live', t.doc_live) order by t.title)
            from content.thread_topics x join content.topics t on t.id = x.topic_id where x.thread_id = h.id), '[]') topics
from content.threads h left join crm.accounts ac on ac.id = h.account_id"""


def _render(h: dict) -> dict:
    """Preview of the draft with live links filled in, and which markers still wait on a link."""
    topic = (h.get("topics") or [None])[0]
    h["draft_preview"] = fill_markers(h.get("draft_comment"), topic) if h.get("draft_comment") else None
    h["open_markers"] = open_markers(h["draft_preview"])
    return h


@router.get("/hub/threads")
async def list_threads(c: Ctx = Context, status: str | None = None, platform: str | None = None, topic_id: UUID | None = None,
                       limit: int = 300):
    where, params = ["true"], []
    if status:
        where.append("h.status = any(%s::content.thread_status[])"); params.append(status.split(","))
    if platform:
        where.append("h.platform = any(%s::core.platform[])"); params.append(platform.split(","))
    if topic_id:
        where.append("exists (select 1 from content.thread_topics x where x.thread_id = h.id and x.topic_id = %s)"); params.append(topic_id)
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, THREAD_SQL + f" where {' and '.join(where)} order by h.last_activity_on desc nulls last limit %s", (*params, min(limit, 1000)))
    return [_render(r) for r in rows]


class ThreadIn(BaseModel):
    url: str
    title: str | None = None
    topic_ids: list[UUID]
    why_it_fits: str | None = None


@router.post("/hub/threads")
async def add_thread(t: ThreadIn, c: Ctx = Context):
    """Add a thread by hand. One row per URL: an existing thread just gets linked to the topics."""
    c.need("draft")
    if not t.url.startswith(("http://", "https://")):
        raise HTTPException(400, "Paste the thread's full link")
    async with tenant(c.workspace_id, c.user_id) as conn:
        tid, _ = await th.upsert_thread(conn, c.workspace_id, {"url": t.url, "title": t.title or t.url, "platform": th.platform_of(t.url),
                                                                "why_it_fits": t.why_it_fits, "last_activity_on": date.today()},
                                        t.topic_ids, "backfill")
        row = await fetch_one(conn, THREAD_SQL + " where h.id = %s", (tid,))
    return _render(row) if row else None


class ThreadPatch(BaseModel):
    status: THREAD_STATUS | None = None
    draft_comment: str | None = None
    comment_url: str | None = None
    why_it_fits: str | None = None
    title: str | None = None


@router.patch("/hub/threads/{thread_id}")
async def patch_thread(thread_id: UUID, p: ThreadPatch, c: Ctx = Context):
    """Edit the draft, approve (links filled from the topic), mark posted with the comment link, or skip."""
    c.need("draft")
    is_person = c.user_id is not None
    fields = p.model_dump(exclude_unset=True)
    async with tenant(c.workspace_id, c.user_id) as conn:
        h = await fetch_one(conn, THREAD_SQL + " where h.id = %s for update of h", (thread_id,))
        if not h:
            raise HTTPException(404, "Thread not found")
        draft = fields.get("draft_comment", h["draft_comment"])
        if "draft_comment" in fields and draft:
            problems = th.comment_problems(draft, h["competitor_owned"])
            if problems:
                raise HTTPException(422, " ".join(problems))
        st = fields.get("status")
        if st in ("approved", "posted") and not is_person:
            raise HTTPException(403, "A person approves and posts every comment. Save the draft instead.")
        if st == "approved":
            topic = (h["topics"] or [None])[0]
            filled = fill_markers(draft, topic)
            waiting = open_markers(filled)
            if not filled:
                raise HTTPException(409, "Write the comment first")
            if waiting:
                raise HTTPException(409, f"The link for {', '.join(waiting)} isn't live yet. Approve once it is, or remove it.")
            fields["draft_comment"] = filled
        if st == "posted" and not (fields.get("comment_url") or h["comment_url"]):
            raise HTTPException(400, "Paste the link to your comment")
        if fields:
            await conn.execute(f"update content.threads set {', '.join(f'{k} = %s' for k in fields)} where id = %s",
                               (*fields.values(), thread_id))
        row = await fetch_one(conn, THREAD_SQL + " where h.id = %s", (thread_id,))
    return _render(row) if row else None


class DraftIn(BaseModel):
    body: str


@router.put("/hub/threads/{thread_id}/draft")
async def save_thread_draft(thread_id: UUID, d: DraftIn, c: Ctx = Context):
    """Save a draft comment (MCP and the app). Drafts only: a person approves and posts it."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        h = await fetch_one(conn, "select competitor_owned, status::text from content.threads where id = %s for update", (thread_id,))
        if not h:
            raise HTTPException(404, "Thread not found")
        problems = th.comment_problems(d.body, h["competitor_owned"])
        if problems:
            raise HTTPException(422, " ".join(problems))
        new_status = "to_review" if h["status"] == "changes_needed" else h["status"]
        if h["status"] in ("approved", "posted", "skipped"):
            raise HTTPException(409, "This thread is already approved, posted or skipped")
        await conn.execute("update content.threads set draft_comment = %s, status = %s where id = %s", (d.body.strip(), new_status, thread_id))
        row = await fetch_one(conn, THREAD_SQL + " where h.id = %s", (thread_id,))
    return _render(row) if row else None


@router.post("/hub/threads/{thread_id}/write-draft")
async def write_thread_draft(thread_id: UUID, c: Ctx = Context):
    from ...llm.router import NoModelConfigured
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        h = await fetch_one(conn, """select h.*, s.excerpt from content.threads h left join signals.signals s on s.id = h.signal_id
                                     where h.id = %s""", (thread_id,))
        if not h:
            raise HTTPException(404, "Thread not found")
        topic = await fetch_one(conn, """select t.* from content.topics t join content.thread_topics x on x.topic_id = t.id
                                         where x.thread_id = %s order by t.title limit 1""", (thread_id,))
        if not topic:
            raise HTTPException(400, "Link this thread to a problem or use case first")
        try:
            d = await th.draft_comment(conn, c.workspace_id, h, topic, h.get("excerpt") or "")
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or write the draft with your Claude through MCP.")
        await conn.execute("update content.threads set draft_comment = %s, why_it_fits = coalesce(why_it_fits, %s) where id = %s",
                           (d["comment"], d["why_it_fits"], thread_id))
        row = await fetch_one(conn, THREAD_SQL + " where h.id = %s", (thread_id,))
    return _render(row) if row else None
