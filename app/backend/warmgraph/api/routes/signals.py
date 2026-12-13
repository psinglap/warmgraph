"""Signals inbox, tags, watchlist, topics and runs."""

from __future__ import annotations

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

from ...auth import Context, Ctx
from ...db import fetch, fetch_one, scalar, tenant
from ...llm.router import NoModelConfigured
from ...signals.ai import draft_reply
from ...signals.engine import PLATFORM_ACTION, run_daily

router = APIRouter(tags=["signals"])

SIGNAL_LIST_SQL = """
select s.id, s.kind::text, s.platform::text, s.title, s.excerpt, s.link, s.author_name, s.author_followers,
       s.engagement_text, s.posted_at, s.found_at, s.relevance::text, s.why, s.suggested_action::text,
       s.status::text, s.engaged_on, s.expires_at, s.account_id, a.name as account_name,
       coalesce((select json_agg(json_build_object('id', t.id, 'name', t.name, 'group', t."group", 'phrase', st.matched_phrase,
                 'honest_only', t.honest_only))
                 from signals.signal_tags st join signals.tags t on t.id = st.tag_id where st.signal_id = s.id), '[]') as tags,
       (select json_build_object('id', m.id, 'body', m.body, 'status', m.status, 'channel', m.channel, 'created_via', m.created_via)
          from engage.messages m where m.signal_id = s.id and m.purpose = 'signal_reply'
          order by m.created_at desc limit 1) as draft
from signals.signals s left join crm.accounts a on a.id = s.account_id
"""


@router.get("/signals")
async def list_signals(c: Ctx = Context, status: str | None = None, platform: str | None = None,
                       relevance: str | None = None, group: str | None = None, tag_id: UUID | None = None,
                       q: str | None = None, limit: int = 100, offset: int = 0):
    where, params = ["true"], []
    if status:
        where.append("s.status = any(%s::signals.signal_status[])"); params.append(status.split(","))
    else:
        where.append("s.status in ('new','drafted')")
    if platform:
        where.append("s.platform = any(%s::core.platform[])"); params.append(platform.split(","))
    if relevance:
        where.append("s.relevance = any(%s::core.relevance[])"); params.append(relevance.split(","))
    if group:
        where.append("""exists (select 1 from signals.signal_tags st join signals.tags t on t.id = st.tag_id
                        where st.signal_id = s.id and t."group" = any(%s::signals.tag_group[]))"""); params.append(group.split(","))
    if tag_id:
        where.append("exists (select 1 from signals.signal_tags st where st.signal_id = s.id and st.tag_id = %s)"); params.append(tag_id)
    if q:
        where.append("(s.title ilike %s or s.excerpt ilike %s)"); params += [f"%{q}%", f"%{q}%"]
    sql = SIGNAL_LIST_SQL + " where " + " and ".join(where) + \
        " order by (s.relevance = 'high') desc, s.found_at desc limit %s offset %s"
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, sql, params + [min(limit, 200), offset])
        counts = await fetch(conn, """select platform::text, status::text, count(*)::int n from signals.signals
                                      group by 1, 2""")
    return {"items": rows, "counts": counts}


@router.get("/signals/{signal_id}")
async def get_signal(signal_id: UUID, c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        row = await fetch_one(conn, SIGNAL_LIST_SQL + " where s.id = %s", (signal_id,))
    if not row:
        raise HTTPException(404, "Signal not found")
    return row


class SignalPatch(BaseModel):
    status: Literal["new", "drafted", "engaged", "skipped"]


async def post_reply_allowed(conn, c: Ctx) -> bool:
    """People in the app can record a public reply as posted. API keys (MCP) can only when the workspace
    auto-approves `post_reply`; otherwise the reply waits for a person."""
    if c.user_id is not None:
        return True
    pol = await fetch_one(conn, "select auto_approve from company.approval_policies where action = 'post_reply'")
    return bool(pol and pol["auto_approve"])


@router.patch("/signals/{signal_id}")
async def update_signal(signal_id: UUID, body: SignalPatch, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if body.status == "engaged" and not await post_reply_allowed(conn, c):
            cur = await fetch_one(conn, "select id, status::text from signals.signals where id = %s", (signal_id,))
            if not cur:
                raise HTTPException(404, "Signal not found")
            return {**cur, "queued_for_approval": True,
                    "message": "Not marked engaged: a person posts the reply and marks it engaged in Warmgraph "
                               "(or turn on auto-approve for replies in Settings)."}
        row = await fetch_one(conn, """update signals.signals set status = %s,
                  engaged_on = case when %s = 'engaged' then current_date else engaged_on end,
                  engaged_by = case when %s = 'engaged' then %s else engaged_by end
                  where id = %s returning id, status::text, account_id, person_id, title, link""",
                              (body.status, body.status, body.status, c.user_id, signal_id))
        if not row:
            raise HTTPException(404, "Signal not found")
        if body.status == "engaged":
            await conn.execute("""update engage.messages set status = 'sent', sent_at = now()
                                  where signal_id = %s and purpose = 'signal_reply' and status in ('draft','approved')""", (signal_id,))
            if row["account_id"]:
                await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, actor_user_id,
                                      summary, url, ref_table, ref_id) values (%s,%s,%s,'public_reply',now(),%s,%s,%s,'signals.signals',%s)""",
                                   (c.workspace_id, row["account_id"], row["person_id"], c.user_id,
                                    f"Replied: {row['title']}", row["link"], signal_id))
                await conn.execute("update crm.accounts set last_touch_at = now() where id = %s", (row["account_id"],))
    return row


class DraftBody(BaseModel):
    body: str


@router.put("/signals/{signal_id}/draft")
async def save_draft(signal_id: UUID, body: DraftBody, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        sig = await fetch_one(conn, "select id, platform::text from signals.signals where id = %s", (signal_id,))
        if not sig:
            raise HTTPException(404, "Signal not found")
        msg = await fetch_one(conn, """select id, body from engage.messages where signal_id = %s and purpose = 'signal_reply'
                                       order by created_at desc limit 1""", (signal_id,))
        via = "mcp" if c.user_id is None else "app"
        if msg:
            await conn.execute("insert into engage.message_versions (workspace_id, message_id, body, edited_by) values (%s,%s,%s,%s)",
                               (c.workspace_id, msg["id"], msg["body"], c.user_id))
            await conn.execute("update engage.messages set body = %s where id = %s", (body.body, msg["id"]))
            mid = msg["id"]
        else:
            mid = await scalar(conn, """insert into engage.messages (workspace_id, purpose, channel, signal_id, body, created_by, created_via)
                                        values (%s,'signal_reply',%s,%s,%s,%s,%s) returning id""",
                               (c.workspace_id, PLATFORM_ACTION.get(sig["platform"], "x_reply"), signal_id, body.body, c.user_id, via))
        await conn.execute("update signals.signals set status = 'drafted' where id = %s and status = 'new'", (signal_id,))
    return {"id": mid}


@router.post("/signals/{signal_id}/draft/regenerate")
async def regenerate_draft(signal_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        s = await fetch_one(conn, """select s.id, s.platform::text, s.title, s.excerpt, s.author_name,
               string_agg(t.name, ', ') tag_names, bool_or(t.honest_only) honest_only, max(a.url) our_link
               from signals.signals s left join signals.signal_tags st on st.signal_id = s.id
               left join signals.tags t on t.id = st.tag_id left join company.assets a on a.id = t.asset_id and a.is_live
               where s.id = %s group by s.id""", (signal_id,))
        if not s:
            raise HTTPException(404, "Signal not found")
        try:
            body, model = await draft_reply(conn, c.workspace_id, s, bool(s["honest_only"]), s["our_link"])
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or draft with your Claude through MCP.")
        mid = await scalar(conn, """insert into engage.messages (workspace_id, purpose, channel, signal_id, body, model, created_via)
                                    values (%s,'signal_reply',%s,%s,%s,%s,'warmgraph_ai') returning id""",
                           (c.workspace_id, PLATFORM_ACTION.get(s["platform"], "x_reply"), signal_id, body, model))
        await conn.execute("update signals.signals set status = 'drafted' where id = %s and status = 'new'", (signal_id,))
    return {"id": mid, "body": body}


@router.post("/signals/run")
async def run_now(bg: BackgroundTasks, c: Ctx = Context):
    c.need("draft")
    bg.add_task(run_daily, c.workspace_id)
    return {"started": True}


@router.get("/signals-runs")
async def runs(c: Ctx = Context, limit: int = 10):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select r.*, coalesce((select json_agg(rs) from signals.run_sources rs where rs.run_id = r.id), '[]') sources
                                    from signals.runs r order by started_at desc limit %s""", (limit,))


# ─────────────────────────────────────────────────────────── tags

class TagIn(BaseModel):
    name: str
    group: Literal["us", "pain", "switching", "use_case", "tech", "moment", "adjacent", "topic"]
    priority: Literal["high", "medium", "low"] = "medium"
    honest_only: bool = False
    active: bool = True
    phrases: list[str] = []
    excludes: list[str] = []
    platforms: list[str] = ["reddit", "hacker_news", "stack_overflow", "github", "devto", "youtube", "x", "linkedin"]
    asset_id: UUID | None = None
    audience: list[str] = []      # the tag's own words: with any set, the workspace category words don't apply
    context: list[str] = []


TAG_SQL = """select t.id, t.name, t."group"::text as "group", t.priority::text, t.honest_only, t.active, t.asset_id,
  coalesce((select array_agg(phrase order by phrase) from signals.tag_phrases p where p.tag_id = t.id), '{}') phrases,
  coalesce((select array_agg(term order by term) from signals.tag_excludes e where e.tag_id = t.id), '{}') excludes,
  coalesce((select array_agg(platform::text) from signals.tag_platforms x where x.tag_id = t.id), '{}') platforms,
  coalesce((select array_agg(term order by term) from signals.tag_context_terms ct
            where ct.tag_id = t.id and ct.kind = 'audience'), '{}') audience,
  coalesce((select array_agg(term order by term) from signals.tag_context_terms ct
            where ct.tag_id = t.id and ct.kind = 'context'), '{}') context,
  (select count(*)::int from signals.signal_tags st where st.tag_id = t.id) signals
  from signals.tags t"""


async def _write_tag_children(conn, ws: UUID, tag_id, t: TagIn) -> None:
    await conn.execute("delete from signals.tag_phrases where tag_id = %s", (tag_id,))
    await conn.execute("delete from signals.tag_excludes where tag_id = %s", (tag_id,))
    await conn.execute("delete from signals.tag_platforms where tag_id = %s", (tag_id,))
    await conn.execute("delete from signals.tag_context_terms where tag_id = %s", (tag_id,))
    for p in {p.strip() for p in t.phrases if p.strip()}:
        await conn.execute("insert into signals.tag_phrases (workspace_id, tag_id, phrase) values (%s,%s,%s)", (ws, tag_id, p))
    for e in {e.strip() for e in t.excludes if e.strip()}:
        await conn.execute("insert into signals.tag_excludes (workspace_id, tag_id, term) values (%s,%s,%s)", (ws, tag_id, e))
    for p in set(t.platforms):
        await conn.execute("insert into signals.tag_platforms (workspace_id, tag_id, platform) values (%s,%s,%s)", (ws, tag_id, p))
    for kind, terms in (("audience", t.audience), ("context", t.context)):
        for term in {x.strip() for x in terms if x.strip()}:
            await conn.execute("""insert into signals.tag_context_terms (workspace_id, tag_id, kind, term)
                                  values (%s,%s,%s,%s) on conflict do nothing""", (ws, tag_id, kind, term))


@router.get("/tags")
async def list_tags(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, TAG_SQL + ' order by t."group", t.name')


@router.post("/tags")
async def create_tag(t: TagIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        tag_id = await scalar(conn, """insert into signals.tags (workspace_id, name, "group", priority, honest_only, active, asset_id)
                                       values (%s,%s,%s,%s,%s,%s,%s) returning id""",
                              (c.workspace_id, t.name, t.group, t.priority, t.honest_only, t.active, t.asset_id))
        await _write_tag_children(conn, c.workspace_id, tag_id, t)
        return await fetch_one(conn, TAG_SQL + " where t.id = %s", (tag_id,))


@router.put("/tags/{tag_id}")
async def update_tag(tag_id: UUID, t: TagIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        ok = await scalar(conn, """update signals.tags set name=%s, "group"=%s, priority=%s, honest_only=%s, active=%s, asset_id=%s
                                   where id = %s returning id""",
                          (t.name, t.group, t.priority, t.honest_only, t.active, t.asset_id, tag_id))
        if not ok:
            raise HTTPException(404, "Tag not found")
        await _write_tag_children(conn, c.workspace_id, tag_id, t)
        return await fetch_one(conn, TAG_SQL + " where t.id = %s", (tag_id,))


@router.delete("/tags/{tag_id}")
async def delete_tag(tag_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from signals.tags where id = %s", (tag_id,))
    return {"deleted": True}


# ─────────────────────────────────────────────────────────── watchlist, topics, category terms

class WatchIn(BaseModel):
    platform: Literal["x", "linkedin", "rss", "youtube", "github"]
    url_or_handle: str
    kind: Literal["own", "competitor", "account", "creator"] = "competitor"
    competitor_id: UUID | None = None


@router.get("/watch")
async def list_watch(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select w.id, w.platform::text, w.url_or_handle, w.kind::text, w.active, w.competitor_id,
                                           co.name as competitor_name
                                    from signals.watch_targets w left join company.competitors co on co.id = w.competitor_id
                                    order by w.kind, w.platform""")


@router.post("/watch")
async def add_watch(w: WatchIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch_one(conn, """insert into signals.watch_targets (workspace_id, platform, url_or_handle, kind, competitor_id)
                                        values (%s,%s,%s,%s,%s) on conflict (workspace_id, platform, url_or_handle)
                                        do update set active = true returning id""",
                               (c.workspace_id, w.platform, w.url_or_handle.strip(), w.kind, w.competitor_id))


@router.delete("/watch/{watch_id}")
async def remove_watch(watch_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from signals.watch_targets where id = %s", (watch_id,))
    return {"deleted": True}


class TopicsIn(BaseModel):
    platform: Literal["stack_overflow", "devto", "reddit"]
    topics: list[str]


@router.get("/topics")
async def list_topics(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, "select platform::text, array_agg(topic order by topic) topics from signals.platform_topics group by 1")


@router.put("/topics")
async def set_topics(body: TopicsIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from signals.platform_topics where platform = %s", (body.platform,))
        for t in {t.strip().lower() for t in body.topics if t.strip()}:
            await conn.execute("insert into signals.platform_topics (workspace_id, platform, topic) values (%s,%s,%s)",
                               (c.workspace_id, body.platform, t))
    return {"saved": True}


class TermsIn(BaseModel):
    strong: list[str] = []
    context: list[str] = []


@router.get("/category-terms")
async def get_terms(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, "select term, strength::text from signals.category_terms order by term")
    return {"strong": [r["term"] for r in rows if r["strength"] == "strong"],
            "context": [r["term"] for r in rows if r["strength"] == "context"]}


@router.put("/category-terms")
async def set_terms(body: TermsIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from signals.category_terms")
        for strength, terms in (("strong", body.strong), ("context", body.context)):
            for t in {t.strip() for t in terms if t.strip()}:
                await conn.execute("""insert into signals.category_terms (workspace_id, term, strength) values (%s,%s,%s)
                                      on conflict (workspace_id, term) do nothing""", (c.workspace_id, t, strength))
    return {"saved": True}
