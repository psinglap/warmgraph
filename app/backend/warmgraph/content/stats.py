"""Daily engagement sync (port of the 06:00 routine Part A).

Writes today's totals per published post into analytics.post_metrics_daily. Change since yesterday is
computed by the analytics.platform_daily view, so there are no "Prev" columns to maintain.
Also auto-links Hacker News submissions to posts by URL, and checks whether linked assets are live.
"""

from __future__ import annotations

import re
from datetime import date
from uuid import UUID

import httpx

from ..config import settings
from ..crypto import unseal
from ..db import fetch, fetch_one, tenant


async def _upsert(conn, ws, post_id, **m) -> None:
    cols = ["impressions", "reactions", "comments", "shares", "clicks", "views", "stars", "forks"]
    vals = [m.get(k) for k in cols]
    await conn.execute(f"""insert into analytics.post_metrics_daily (workspace_id, post_id, date, {', '.join(cols)})
        values (%s,%s,%s,{', '.join('coalesce(%s,0)' if k not in ('stars', 'forks') else '%s' for k in cols)})
        on conflict (post_id, date) do update set {', '.join(f'{k} = coalesce(excluded.{k}, analytics.post_metrics_daily.{k})' for k in cols)}""",
        (ws, post_id, date.today(), *vals))


def youtube_id(url: str) -> str | None:
    m = re.search(r"(?:youtu\.be/|[?&]v=|/shorts/|/embed/|/live/)([A-Za-z0-9_-]{11})", url or "")
    return m.group(1) if m else None


async def youtube_stats(http: httpx.AsyncClient, key: str, video_id: str) -> dict | None:
    """Views, likes and comments for a public video (YouTube Data API, 1 quota unit). None if not public."""
    r = await http.get("https://www.googleapis.com/youtube/v3/videos", params={"part": "statistics,status", "id": video_id, "key": key})
    r.raise_for_status()
    items = r.json().get("items") or []
    if not items or (items[0].get("status") or {}).get("privacyStatus") != "public":
        return None
    s = items[0].get("statistics") or {}
    return {"views": int(s.get("viewCount", 0)), "reactions": int(s.get("likeCount", 0)), "comments": int(s.get("commentCount", 0))}


async def save_manual(conn, workspace_id, post_id, day: date | None = None, **m) -> None:
    """Stats typed in by a person (LinkedIn and X can't be pulled for free). Only the given numbers change."""
    cols = [k for k in ("impressions", "reactions", "comments", "shares", "clicks", "views") if m.get(k) is not None]
    if not cols:
        return
    await conn.execute(f"""insert into analytics.post_metrics_daily (workspace_id, post_id, date, {', '.join(cols)})
        values (%s,%s,%s,{', '.join('%s' for _ in cols)})
        on conflict (post_id, date) do update set {', '.join(f'{k} = excluded.{k}' for k in cols)}""",
        (workspace_id, post_id, day or date.today(), *[int(m[k]) for k in cols]))


async def run(workspace_id: UUID | str) -> dict:
    counts: dict[str, int] = {}
    errors: list[str] = []
    async with tenant(workspace_id) as conn:
        posts = await fetch(conn, """select p.id, p.platform::text platform, p.live_url, p.canonical_url, p.title, p.status::text status,
                                            a.url as asset_url, p.asset_type::text asset_type
                                     from content.posts p left join company.assets a on a.id = p.gate_asset_id
                                     where p.status in ('published','ready','scheduled')""")
        devto_row = await fetch_one(conn, "select secret_encrypted from integrations.connections where provider='devto' and status='active' limit 1")
        yt_row = await fetch_one(conn, "select secret_encrypted from integrations.connections where provider='youtube' and status='active' limit 1")
    devto_key = unseal(devto_row["secret_encrypted"]).get("api_key") if devto_row else None
    yt_key = (unseal(yt_row["secret_encrypted"]).get("api_key") if yt_row else None) or settings().youtube_api_key or None

    async with httpx.AsyncClient(timeout=25, headers={"User-Agent": settings().user_agent}) as http:
        async with tenant(workspace_id) as conn:
            devto_articles = None
            for p in posts:
                url, pl = p["live_url"] or "", p["platform"]
                try:
                    if pl == "hacker_news":
                        if not url and p["canonical_url"] and p["status"] in ("ready", "published"):
                            hits = (await http.get("https://hn.algolia.com/api/v1/search", params={
                                "query": p["canonical_url"], "restrictSearchableAttributes": "url", "tags": "story"})).json().get("hits", [])
                            hit = next((h for h in hits if h.get("url", "").rstrip("/") == p["canonical_url"].rstrip("/")), None)
                            if hit:
                                url = f"https://news.ycombinator.com/item?id={hit['objectID']}"
                                await conn.execute("update content.posts set live_url = %s, status = 'published', published_at = coalesce(published_at, now()) where id = %s",
                                                   (url, p["id"]))
                        m = re.search(r"item\?id=(\d+)", url)
                        if m:
                            it = (await http.get(f"https://hacker-news.firebaseio.com/v0/item/{m.group(1)}.json")).json() or {}
                            await _upsert(conn, workspace_id, p["id"], reactions=it.get("score", 0), comments=it.get("descendants", 0))
                            counts[pl] = counts.get(pl, 0) + 1
                    elif pl == "reddit":
                        m = re.search(r"/comments/([a-z0-9]+)", url)
                        if m:
                            d = (await http.get(f"https://www.reddit.com/comments/{m.group(1)}.json?limit=1")).json()
                            post = d[0]["data"]["children"][0]["data"]
                            await _upsert(conn, workspace_id, p["id"], reactions=post.get("score", 0), comments=post.get("num_comments", 0))
                            counts[pl] = counts.get(pl, 0) + 1
                    elif pl == "stack_overflow":
                        m = re.search(r"(?:/a/|#)(\d+)", url)
                        if m:
                            a = (await http.get(f"https://api.stackexchange.com/2.3/answers/{m.group(1)}", params={"site": "stackoverflow"})).json().get("items", [{}])[0]
                            q = (await http.get(f"https://api.stackexchange.com/2.3/answers/{m.group(1)}/questions", params={"site": "stackoverflow"})).json().get("items", [{}])[0]
                            await _upsert(conn, workspace_id, p["id"], reactions=a.get("score", 0), impressions=q.get("view_count", 0))
                            counts[pl] = counts.get(pl, 0) + 1
                    elif pl == "devto" and url and devto_key:
                        if devto_articles is None:
                            devto_articles = (await http.get("https://dev.to/api/articles/me/all", params={"per_page": 100},
                                                             headers={"api-key": devto_key})).json()
                        a = next((a for a in devto_articles if a.get("url") == url or a.get("canonical_url") == url), None)
                        if a:
                            await _upsert(conn, workspace_id, p["id"], impressions=a.get("page_views_count") or 0,
                                          reactions=a.get("public_reactions_count") or 0, comments=a.get("comments_count") or 0)
                            counts[pl] = counts.get(pl, 0) + 1
                    elif pl == "youtube" and url and yt_key:
                        vid = youtube_id(url)
                        if vid:
                            st = await youtube_stats(http, yt_key, vid)
                            if st:            # only public videos count; unlisted/private stay pending
                                await _upsert(conn, workspace_id, p["id"], **st)
                                counts[pl] = counts.get(pl, 0) + 1
                    elif p["asset_type"] == "code" and "github.com" in (p["asset_url"] or url):
                        m = re.search(r"github\.com/([^/]+)/([^/#?]+)", p["asset_url"] or url)
                        if m:
                            repo = (await http.get(f"https://api.github.com/repos/{m.group(1)}/{m.group(2)}")).json()
                            await _upsert(conn, workspace_id, p["id"], stars=repo.get("stargazers_count"), forks=repo.get("forks_count"))
                            counts["github"] = counts.get("github", 0) + 1
                except Exception as e:  # one source failing never stops the rest
                    errors.append(f"{pl}: {str(e)[:120]}")
    return {"updated": counts, "lagging": errors}


async def check_assets(workspace_id: UUID | str) -> int:
    """Mark assets live when their URL answers 200. Clears go-live gates automatically."""
    changed = 0
    async with tenant(workspace_id) as conn:
        assets = await fetch(conn, "select id, url, is_live from company.assets where url is not null")
        async with httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": settings().user_agent}) as http:
            for a in assets:
                try:
                    live = (await http.head(a["url"])).status_code < 400 or (await http.get(a["url"])).status_code < 400
                except httpx.HTTPError:
                    live = False
                if live != a["is_live"]:
                    changed += 1
                await conn.execute("update company.assets set is_live = %s, live_checked_at = now() where id = %s", (live, a["id"]))
    return changed
