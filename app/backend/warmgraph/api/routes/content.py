"""Content: channel posts (one per platform version), review, AI post writing, assets, analytics.

A post can belong to a problem or use case (topic) and link to its blog, doc or code; its post_link always
follows the topic's current link, and the go-live gate holds it until that link is live. Approval policies
(schedule_post, publish_post) apply to API-key callers exactly as in the app.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ...auth import Context, Ctx
from ...content import generator
from ...content.hub import CARD_SQL
from ...content.links import check_link, post_now_url, topic_link
from ...content.publisher import approval_gate
from ...content.stats import save_manual
from ...db import fetch, fetch_one, scalar, tenant
from ...llm.router import NoModelConfigured, complete
from ...signals.ai import company_context

router = APIRouter(tags=["content"])

POST_SQL = f"""select p.id, p.title, p.platform::text, p.asset_type::text, p.status::text, p.body, p.target, p.canonical_url,
  p.due_date, p.publish_at, p.published_at, p.live_url, p.notes, p.source_kind::text, p.source_ref_id, p.created_via::text,
  p.gate_asset_id, a.title gate_asset_title, g.gate, g.is_clear, p.updated_at, {CARD_SQL} as card,
  p.topic_id, t.title topic_title, t.kind::text topic_kind, p.links_to, p.why, p.post_type, p.post_link, p.publish_method,
  p.owner_user_id, p.reviewer_user_id, p.social_identity_id, si.handle social_handle, p.series_id, se.name series_name,
  p.image_alt, p.link_ok, p.link_status, p.link_checked_at, p.approved_at, p.fact_sheet, p.hooks,
  case p.links_to when 'blog' then t.blog_live when 'doc' then t.doc_live when 'code' then t.code_live end as link_live,
  coalesce(p.publish_method, ps.publish_method) as method,
  (select json_build_object('date', m.date, 'impressions', m.impressions, 'reactions', m.reactions, 'comments', m.comments,
                            'shares', m.shares, 'clicks', m.clicks, 'views', m.views, 'stars', m.stars, 'forks', m.forks)
     from analytics.post_metrics_daily m where m.post_id = p.id order by m.date desc limit 1) metrics,
  coalesce((select json_agg(json_build_object('decision', r.decision, 'comment', r.comment, 'at', r.at) order by r.at desc)
     from content.post_reviews r where r.post_id = p.id), '[]') reviews
from content.posts p join content.post_gate g on g.post_id = p.id left join company.assets a on a.id = p.gate_asset_id
left join content.topics t on t.id = p.topic_id left join company.social_identities si on si.id = p.social_identity_id
left join content.series se on se.id = p.series_id
left join content.platform_settings ps on ps.card = {CARD_SQL}"""

STATUSES = Literal["idea", "draft", "in_review", "changes_needed", "ready", "scheduled", "published", "failed"]
LINKS_TO = Literal["blog", "doc", "code"]
POST_TYPES = Literal["text", "image", "carousel", "video", "link_preview"]
METHODS = Literal["auto", "one_click", "manual", "website"]


def decorate(p: dict | None) -> dict | None:
    """Add the one-click 'Post now' link (Hacker News submit form, the Stack Overflow question, a subreddit's form)."""
    if p:
        link = p.get("post_link") or p.get("canonical_url")
        p["post_now_url"] = post_now_url(p["platform"], p["title"], link, p.get("target"))
    return p


async def one(conn, post_id) -> dict | None:
    return decorate(await fetch_one(conn, POST_SQL + " where p.id = %s", (post_id,)))


@router.get("/posts")
async def list_posts(c: Ctx = Context, status: str | None = None, platform: str | None = None, topic_id: UUID | None = None,
                     card: str | None = None):
    where, params = ["true"], []
    if status:
        where.append("p.status = any(%s::content.post_status[])"); params.append(status.split(","))
    if platform:
        where.append("p.platform = any(%s::core.platform[])"); params.append(platform.split(","))
    if topic_id:
        where.append("p.topic_id = %s"); params.append(topic_id)
    if card:
        where.append(f"{CARD_SQL} = any(%s)"); params.append(card.split(","))
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, POST_SQL + f" where {' and '.join(where)} order by coalesce(p.publish_at, p.due_date::timestamptz, p.updated_at) desc limit 500", params)
    return [decorate(r) for r in rows]


class PostIn(BaseModel):
    title: str
    platform: str
    body: str = ""
    asset_type: Literal["post", "blog", "doc", "code", "video"] = "post"
    status: STATUSES = "draft"
    target: str | None = None
    canonical_url: str | None = None
    due_date: date | None = None
    publish_at: datetime | None = None
    gate_asset_id: UUID | None = None
    notes: str | None = None
    topic_id: UUID | None = None
    links_to: LINKS_TO | None = None
    why: str | None = None
    post_type: POST_TYPES | None = None
    post_link: str | None = None
    publish_method: METHODS | None = None
    reviewer_user_id: UUID | None = None
    owner_user_id: UUID | None = None
    social_identity_id: UUID | None = None
    series_id: UUID | None = None
    image_alt: str | None = None


async def _topic(conn, topic_id) -> dict | None:
    return await fetch_one(conn, "select * from content.topics where id = %s", (topic_id,)) if topic_id else None


async def _check_gate(conn, post_id, status: str | None) -> None:
    if status in ("scheduled", "published"):
        g = await fetch_one(conn, "select gate, is_clear from content.post_gate where post_id = %s", (post_id,))
        if g and not g["is_clear"]:
            raise HTTPException(409, f"This post can't go out yet: {g['gate'].replace('⛔ ', '')}. It goes when that link is live.")


@router.post("/posts")
async def create_post(p: PostIn, c: Ctx = Context):
    c.need("draft")
    is_person = c.user_id is not None
    async with tenant(c.workspace_id, c.user_id) as conn:
        status = await approval_gate(conn, is_person, p.status)
        topic = await _topic(conn, p.topic_id)
        if p.topic_id and not topic:
            raise HTTPException(404, "Problem or use case not found")
        link = topic_link(topic, p.links_to) if topic else p.post_link
        approved = is_person and status in ("ready", "scheduled", "published")
        pid = await scalar(conn, """insert into content.posts (workspace_id, title, platform, body, asset_type, status, target, canonical_url,
                                    due_date, publish_at, gate_asset_id, notes, owner_user_id, created_via, topic_id, links_to, why, post_type,
                                    post_link, publish_method, reviewer_user_id, social_identity_id, series_id, image_alt, approved_at, approved_by,
                                    source_kind, source_ref_id)
                                    values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s) returning id""",
                           (c.workspace_id, p.title, p.platform, p.body, p.asset_type, status, p.target, p.canonical_url,
                            p.due_date, p.publish_at, p.gate_asset_id, p.notes, p.owner_user_id or c.user_id, "app" if is_person else "mcp",
                            p.topic_id, p.links_to, p.why, p.post_type, link, p.publish_method, p.reviewer_user_id, p.social_identity_id,
                            p.series_id, p.image_alt, datetime.now() if approved else None, c.user_id if approved else None,
                            ("pain" if topic["kind"] == "problem" else "use_case") if topic else "manual",
                            (topic["pain_id"] or topic["use_case_id"]) if topic else None))
        await _check_gate(conn, pid, status)
        return await one(conn, pid)


@router.get("/posts/{post_id}")
async def get_post(post_id: UUID, c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        p = await one(conn, post_id)
    if not p:
        raise HTTPException(404, "Post not found")
    return p


class PostPatch(BaseModel):
    title: str | None = None
    body: str | None = None
    status: STATUSES | None = None
    asset_type: Literal["post", "blog", "doc", "code", "video"] | None = None
    target: str | None = None
    canonical_url: str | None = None
    due_date: date | None = None
    publish_at: datetime | None = None
    gate_asset_id: UUID | None = None
    live_url: str | None = None
    notes: str | None = None
    topic_id: UUID | None = None
    links_to: LINKS_TO | None = None
    why: str | None = None
    post_type: POST_TYPES | None = None
    post_link: str | None = None
    publish_method: METHODS | None = None
    reviewer_user_id: UUID | None = None
    owner_user_id: UUID | None = None
    social_identity_id: UUID | None = None
    series_id: UUID | None = None
    image_alt: str | None = None
    hooks: list[dict] | None = None
    fact_sheet: list[dict] | None = None


@router.patch("/posts/{post_id}")
async def update_post(post_id: UUID, p: PostPatch, c: Ctx = Context):
    c.need("draft")
    is_person = c.user_id is not None
    if p.status in ("scheduled", "ready", "published") and is_person:
        c.need("publish")
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "select body, status::text, topic_id, links_to, post_link from content.posts where id = %s for update", (post_id,))
        if not old:
            raise HTTPException(404, "Post not found")
        fields = dict(p.model_dump(exclude_unset=True))
        if "status" in fields:
            fields["status"] = await approval_gate(conn, is_person, p.status)
        if p.body is not None and p.body != old["body"]:
            await conn.execute("insert into content.post_versions (workspace_id, post_id, body, edited_by) values (%s,%s,%s,%s)",
                               (c.workspace_id, post_id, old["body"], c.user_id))
            if not is_person:                          # an API-key edit needs a fresh approval
                fields["approved_at"] = None
        topic_id = fields.get("topic_id", old["topic_id"])
        links_to = fields.get("links_to", old["links_to"])
        if topic_id and ({"topic_id", "links_to", "post_link"} & fields.keys()):
            topic = await _topic(conn, topic_id)
            if not topic:
                raise HTTPException(404, "Problem or use case not found")
            fields["post_link"] = topic_link(topic, links_to)    # follows the topic; can't be typed over
            fields["link_ok"] = None
        if fields.get("status") in ("ready", "scheduled", "published") and is_person:
            fields["approved_at"], fields["approved_by"] = datetime.now(), c.user_id
        if fields.get("status") in ("draft", "idea", "changes_needed"):
            fields["approved_at"] = None
        if fields.get("status") == "published" and "live_url" in fields:
            fields["published_at"] = datetime.now()
        from psycopg.types.json import Jsonb
        for k in ("hooks", "fact_sheet"):
            if k in fields:
                fields[k] = Jsonb(fields[k])
        if fields:
            await conn.execute(f"update content.posts set {', '.join(f'{k} = %s' for k in fields)} where id = %s",
                               (*fields.values(), post_id))
        await _check_gate(conn, post_id, fields.get("status"))
        return await one(conn, post_id)


class ReviewIn(BaseModel):
    decision: Literal["approve", "request_changes", "comment"]
    comment: str | None = None


@router.post("/posts/{post_id}/review")
async def review(post_id: UUID, r: ReviewIn, c: Ctx = Context):
    c.need("draft")
    is_person = c.user_id is not None
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("insert into content.post_reviews (workspace_id, post_id, reviewer_user_id, decision, comment) values (%s,%s,%s,%s,%s)",
                           (c.workspace_id, post_id, c.user_id, r.decision, r.comment))
        new_status = {"approve": "ready", "request_changes": "changes_needed"}.get(r.decision)
        if new_status:
            new_status = await approval_gate(conn, is_person, new_status)
            approved = is_person and new_status == "ready"
            await conn.execute("""update content.posts set status = %s, approved_at = case when %s then now() else null end,
                                  approved_by = case when %s then %s::uuid else null end where id = %s""",
                               (new_status, approved, approved, c.user_id, post_id))
        return await one(conn, post_id)


@router.delete("/posts/{post_id}")
async def delete_post(post_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from content.posts where id = %s and status <> 'published'", (post_id,))
    return {"deleted": True}


@router.post("/posts/{post_id}/check-link")
async def check_post_link(post_id: UUID, c: Ctx = Context):
    """Open the post's current link as a stranger would (no sign-in) and record whether it works."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        p = await fetch_one(conn, "select post_link, canonical_url from content.posts where id = %s", (post_id,))
    if not p:
        raise HTTPException(404, "Post not found")
    url = p["post_link"] or p["canonical_url"]
    if not url:
        raise HTTPException(400, "This post has no link to check yet")
    res = await check_link(url)
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update content.posts set link_ok = %s, link_status = %s, link_checked_at = now() where id = %s",
                           (res["ok"], res["status"], post_id))
        return {"check": res, "post": await one(conn, post_id)}


class StatsIn(BaseModel):
    day: date | None = None
    impressions: int | None = Field(default=None, ge=0)
    reactions: int | None = Field(default=None, ge=0)
    comments: int | None = Field(default=None, ge=0)
    shares: int | None = Field(default=None, ge=0)
    clicks: int | None = Field(default=None, ge=0)
    views: int | None = Field(default=None, ge=0)


@router.put("/posts/{post_id}/stats")
async def set_stats(post_id: UUID, s: StatsIn, c: Ctx = Context):
    """Type in stats for platforms that can't be read for free (LinkedIn, X)."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if not await scalar(conn, "select 1 from content.posts where id = %s", (post_id,)):
            raise HTTPException(404, "Post not found")
        await save_manual(conn, c.workspace_id, post_id, s.day, **s.model_dump(exclude={"day"}))
        return await one(conn, post_id)


# ─────────────────────────────────────────────────────────── AI post writing (post-* skills)

class GenerateIn(BaseModel):
    platform: str
    brief: str = ""                       # the person's source text
    topic_id: UUID | None = None
    links_to: LINKS_TO | None = None
    source_kind: Literal["pain", "use_case", "signal", "asset", "manual"] = "manual"
    source_ref_id: UUID | None = None
    gate_asset_id: UUID | None = None
    target: str | None = None
    asset_type: Literal["post", "blog", "doc", "code", "video"] = "post"


@router.post("/posts/generate")
async def generate(g: GenerateIn, c: Ctx = Context):
    """Fact sheet first, then two hooks or titles, the body and its counts; saved as a Draft for review."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        topic = await _topic(conn, g.topic_id)
        if g.topic_id and not topic:
            raise HTTPException(404, "Problem or use case not found")
        if not topic and g.source_kind in ("pain", "use_case") and g.source_ref_id:
            col = "pain_id" if g.source_kind == "pain" else "use_case_id"
            topic = await fetch_one(conn, f"select * from content.topics where {col} = %s", (g.source_ref_id,))
        extra = ""
        if g.source_kind == "signal" and g.source_ref_id:
            s = await fetch_one(conn, "select title, excerpt, link from signals.signals where id = %s", (g.source_ref_id,))
            extra = f"A public conversation: {s['title']}. {s['excerpt'] or ''} ({s['link']})" if s else ""
        asset = await fetch_one(conn, "select title, url from company.assets where id = %s", (g.gate_asset_id,)) if g.gate_asset_id else None
        if asset and asset["url"]:
            extra += f"\nLinked page: {asset['title']} {asset['url']}"
        links_to = g.links_to or next((k for k in ("blog", "code", "doc") if topic and topic.get(f"{k}_url")), None) if topic else g.links_to
        facts = await generator.build_fact_sheet(conn, topic, g.brief, extra.strip())
        if not facts:
            raise HTTPException(400, "Nothing to write from yet. Add approved claims, pick a problem or use case, or paste the source text.")
        rules = await generator.playbook_for(conn, g.platform)
        system = generator.system_prompt(g.platform, rules, facts, await company_context(conn))
        prompt = (f"Platform: {g.platform}\n" + (f"Problem or use case: {topic['title']}\n" if topic else "")
                  + (f"Where: {g.target}\n" if g.target else "") + (f"Brief: {g.brief}\n" if g.brief else ""))
        try:
            res = await complete(conn, c.workspace_id, "long", system, prompt, schema=generator.GEN_SCHEMA, max_tokens=4000)
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or write with your Claude through MCP.")
        link = topic_link(topic, links_to) if topic else (asset["url"] if asset else None)
        out = generator.shape_result(g.platform, res.data or {}, facts, link)
        notes = ("Check before approving: " + " ".join(out["issues"])) if out["issues"] else None
        from psycopg.types.json import Jsonb
        pid = await scalar(conn, """insert into content.posts (workspace_id, title, platform, asset_type, body, status, source_kind, source_ref_id,
                                    gate_asset_id, notes, owner_user_id, created_via, topic_id, links_to, post_link, target, fact_sheet, hooks)
                                    values (%s,%s,%s,%s,%s,'draft',%s,%s,%s,%s,%s,'warmgraph_ai',%s,%s,%s,%s,%s,%s) returning id""",
                           (c.workspace_id, out["title"] or f"{g.platform} post", g.platform, g.asset_type, out["body"],
                            ("pain" if topic["kind"] == "problem" else "use_case") if topic else g.source_kind,
                            (topic["pain_id"] or topic["use_case_id"]) if topic else g.source_ref_id,
                            g.gate_asset_id, notes, c.user_id, topic["id"] if topic else None, links_to if topic else None, link,
                            g.target or out.get("target_suggestion") or None, Jsonb(out["fact_sheet"]), Jsonb(out["hooks"])))
        post = await one(conn, pid)
        assert post is not None
        post["check"] = {"issues": out["issues"], "counts": out["counts"]}
        return post


# ─────────────────────────────────────────────────────────── series

class SeriesIn(BaseModel):
    name: str


@router.get("/series")
async def list_series(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, "select id, name from content.series order by name")


@router.post("/series")
async def create_series(s: SeriesIn, c: Ctx = Context):
    c.need("draft")
    name = s.name.strip()
    if not name:
        raise HTTPException(400, "Give the series a name")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch_one(conn, """insert into content.series (workspace_id, name) values (%s,%s)
                                        on conflict (workspace_id, name) do update set name = excluded.name returning id, name""",
                               (c.workspace_id, name))


# ─────────────────────────────────────────────────────────── assets

class AssetIn(BaseModel):
    kind: Literal["blog", "doc", "repo", "video", "page"]
    title: str
    url: str | None = None
    is_live: bool = False


@router.get("/assets")
async def list_assets(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select a.id, a.kind::text, a.title, a.url, a.is_live, a.live_checked_at,
                                    (select count(*)::int from content.posts p where p.gate_asset_id = a.id and p.status <> 'published') waiting_posts
                                    from company.assets a order by a.kind, a.title""")


@router.post("/assets")
async def create_asset(a: AssetIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch_one(conn, "insert into company.assets (workspace_id, kind, title, url, is_live) values (%s,%s,%s,%s,%s) returning id",
                               (c.workspace_id, a.kind, a.title, a.url, a.is_live))


@router.patch("/assets/{asset_id}")
async def update_asset(asset_id: UUID, a: AssetIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update company.assets set kind=%s, title=%s, url=%s, is_live=%s where id = %s",
                           (a.kind, a.title, a.url, a.is_live, asset_id))
    return {"updated": True}


# ─────────────────────────────────────────────────────────── analytics

@router.get("/analytics")
async def analytics(c: Ctx = Context, days: int = 30):
    async with tenant(c.workspace_id, c.user_id) as conn:
        daily = await fetch(conn, """select date, platform, live_posts::int, impressions::int, reactions::int, comments::int,
                                     d_impressions::int, d_reactions::int from analytics.platform_daily
                                     where date > current_date - %s order by date""", (days,))
        top = await fetch(conn, """with t as (select post_id, max(impressions) imp, max(reactions) rea from analytics.post_metrics_daily
                                   where date > current_date - %s group by post_id)
                                   select p.id, p.title, p.platform::text, p.live_url, t.imp::int impressions, t.rea::int reactions
                                   from t join content.posts p on p.id = t.post_id order by t.imp desc nulls last limit 10""", (days,))
        digests = await fetch(conn, "select kind::text, date, status::text, text from analytics.digests order by date desc, kind limit 15")
    return {"daily": daily, "top_posts": top, "digests": digests}
