"""golive_check: is each topic's blog, doc and code public yet? (skill 23 step 5, github-usecase go-live (4))

Checks every Blog/Doc/Code URL without signing in. On a change: set *_live, propagate to posts and threads,
move waiting threads to review with their links filled, and move the topic to Live once its blog is live.
Reports only when something changed.
"""

from __future__ import annotations

from uuid import UUID

import httpx

from ..config import settings
from ..db import fetch, tenant
from .links import KINDS, check_link
from .topics import update_topic


async def run(workspace_id: UUID | str, http: httpx.AsyncClient | None = None) -> str | None:
    async with tenant(workspace_id) as conn:
        topics = await fetch(conn, """select id, title, blog_url, blog_live, doc_url, doc_live, code_url, code_live
                                      from content.topics where coalesce(blog_url, doc_url, code_url) is not null""")
    own = http is None
    http = http or httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": settings().user_agent})
    changes: list[str] = []
    try:
        for t in topics:
            fields: dict = {}
            for kind in KINDS:
                url = t[f"{kind}_url"]
                if not url:
                    continue
                live = (await check_link(url, http))["ok"]
                if live != t[f"{kind}_live"]:
                    fields[f"{kind}_live"] = live
            async with tenant(workspace_id) as conn:
                await conn.execute("update content.topics set links_checked_at = now() where id = %s", (t["id"],))
                if fields:
                    res = await update_topic(conn, t["id"], fields)
                    went = [k.removesuffix("_live") for k, v in fields.items() if v]
                    gone = [k.removesuffix("_live") for k, v in fields.items() if not v]
                    bits = []
                    if went:
                        bits.append(f"{' and '.join(went)} now live")
                    if gone:
                        bits.append(f"{' and '.join(gone)} no longer public")
                    if res and res["changed"].get("released_threads"):
                        bits.append(f"{res['changed']['released_threads']} threads ready to review")
                    changes.append(f"{t['title']}: {', '.join(bits)}")
    finally:
        if own:
            await http.aclose()
    return "; ".join(changes) if changes else None
