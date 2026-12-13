"""Content hub home: one card per channel with live totals and its publishing settings."""

from __future__ import annotations

from uuid import UUID

from psycopg import AsyncConnection

from ..db import fetch, scalar

# card key → label, which posts belong to it, default publishing method
CARDS: list[dict] = [
    {"card": "blog", "label": "Blog", "platform": "web", "method": "website"},
    {"card": "docs", "label": "Docs", "platform": "web", "method": "website"},
    {"card": "github", "label": "GitHub", "platform": "github", "method": "manual"},
    {"card": "x", "label": "X", "platform": "x", "method": "manual"},
    {"card": "linkedin", "label": "LinkedIn page", "platform": "linkedin", "method": "manual"},
    {"card": "reddit", "label": "Reddit", "platform": "reddit", "method": "auto"},
    {"card": "hacker_news", "label": "Hacker News", "platform": "hacker_news", "method": "one_click"},
    {"card": "stack_overflow", "label": "Stack Overflow", "platform": "stack_overflow", "method": "one_click"},
    {"card": "devto", "label": "dev.to / Hashnode", "platform": "devto", "method": "auto"},
    {"card": "youtube", "label": "YouTube", "platform": "youtube", "method": "manual"},
]
CARD_KEYS = [c["card"] for c in CARDS]

# SQL expression mapping a post row (alias p) to its card
CARD_SQL = """case when p.platform = 'web' and p.asset_type = 'doc' then 'docs'
                   when p.platform = 'web' then 'blog'
                   when p.platform = 'hashnode' then 'devto'
                   else p.platform::text end"""


def card_of(platform: str, asset_type: str | None = None) -> str:
    if platform == "web":
        return "docs" if asset_type == "doc" else "blog"
    return "devto" if platform == "hashnode" else platform


async def ensure_defaults(conn: AsyncConnection, ws: UUID | str) -> None:
    """Platform settings for every card (existing workspaces too) and the current playbook seeds. Idempotent."""
    from ..defaults import sync_seed_rules

    have = {r["card"] for r in await fetch(conn, "select card from content.platform_settings")}
    if len(have) < len(CARDS):
        auto_social = {r["platform"] for r in await fetch(conn, "select platform::text from company.social_identities where auto_publish")}
        for i, c in enumerate(CARDS):
            if c["card"] in have:
                continue
            method = "auto" if c["card"] in auto_social else c["method"]
            await conn.execute("""insert into content.platform_settings (workspace_id, platform, card, publish_method, position)
                                  values (%s,%s,%s,%s,%s) on conflict do nothing""", (ws, c["platform"], c["card"], method, i))
    await sync_seed_rules(conn, ws)


async def platform_cards(conn: AsyncConnection) -> list[dict]:
    settings = {r["card"]: r for r in await fetch(conn, "select card, enabled, publish_method, position from content.platform_settings")}
    totals = {r["card"]: r for r in await fetch(conn, f"""
        with latest as (select distinct on (post_id) post_id, impressions, reactions, comments, shares, clicks, views
                        from analytics.post_metrics_daily order by post_id, date desc)
        select {CARD_SQL} as card,
               count(*)::int posts,
               count(*) filter (where p.status in ('idea','draft'))::int drafts,
               count(*) filter (where p.status in ('in_review','changes_needed','ready','scheduled'))::int in_pipeline,
               count(*) filter (where p.status = 'in_review')::int in_review,
               count(*) filter (where p.status = 'published')::int published,
               count(*) filter (where p.status = 'failed')::int failed,
               count(*) filter (where p.status not in ('published','failed') and not g.is_clear)::int waiting_on_links,
               coalesce(sum(greatest(l.impressions, l.views)), 0)::int reach,
               coalesce(sum(l.reactions), 0)::int reactions, coalesce(sum(l.comments), 0)::int comments,
               coalesce(sum(l.shares), 0)::int shares, coalesce(sum(l.clicks), 0)::int clicks,
               min(p.due_date) filter (where p.status not in ('published','failed')) next_due,
               min(p.publish_at) filter (where p.status = 'scheduled') next_scheduled
        from content.posts p join content.post_gate g on g.post_id = p.id left join latest l on l.post_id = p.id
        group by 1""")}
    zero = {"posts": 0, "drafts": 0, "in_pipeline": 0, "in_review": 0, "published": 0, "failed": 0, "waiting_on_links": 0,
            "reach": 0, "reactions": 0, "comments": 0, "shares": 0, "clicks": 0, "next_due": None, "next_scheduled": None}
    out = []
    for i, c in enumerate(CARDS):
        s = settings.get(c["card"], {})
        t = {k: v for k, v in (totals.get(c["card"]) or zero).items() if k != "card"}
        out.append({"card": c["card"], "label": c["label"], "platform": c["platform"],
                    "enabled": s.get("enabled", True), "publish_method": s.get("publish_method", c["method"]),
                    "position": s.get("position", i), **t})
    return sorted(out, key=lambda c: (not c["enabled"], c["position"]))


async def effective_method(conn: AsyncConnection, post: dict) -> str:
    """The post's own publishing method, else its card's."""
    if post.get("publish_method"):
        return post["publish_method"]
    card = card_of(post["platform"], post.get("asset_type"))
    m = await scalar(conn, "select publish_method from content.platform_settings where card = %s", (card,))
    return m or next((c["method"] for c in CARDS if c["card"] == card), "manual")
