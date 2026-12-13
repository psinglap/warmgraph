"""Publishing approved posts (port of the Posting routine and hub.py job_post).

A post is published only when ALL hold: status is 'ready' or 'scheduled'; the go-live gate is clear; no live URL
yet; publish time is due (or empty); the platform has an automatic connector. At most 3 per platform per run.
A failure marks the post 'failed' with the reason; it is never retried in the same run.

Approval: the workspace's `publish_post` policy is enforced here. Unless it auto-approves, a post goes out only
when a person approved it (approved_at set by a person's review, or a person moving it to ready/scheduled).
API-key callers (MCP) can't approve; their status changes go through `approval_gate`, like `schedule_post`.
The channel's publishing method must be Auto (a post or card set to One-click, Manual or Website is never posted).

Automatic: dev.to (API key), Reddit and Hashnode (Composio). Manual by design: Hacker News, Stack Overflow.
LinkedIn page and X: through Composio, only for a social identity with auto_publish on (text only for now;
the LinkedIn page also needs LinkedIn's Community Management API approval on the Composio app).
"""

from __future__ import annotations

import logging
import re
from uuid import UUID

import httpx

from ..crypto import unseal
from ..db import fetch, fetch_one, tenant
from ..connectors import composio

log = logging.getLogger(__name__)
AUTOMATIC = {"devto", "reddit", "hashnode", "linkedin", "x"}
OPT_IN = {"linkedin", "x"}
MANUAL_ALWAYS = {"hacker_news", "stack_overflow"}


def clean_body(md: str) -> str:
    lines = [l for l in md.splitlines() if not l.strip().startswith(("<image", "![", "<img"))]
    while lines and (not lines[-1].strip() or re.fullmatch(r"(#\w+\s*)+", lines[-1].strip())):
        lines.pop()
    return "\n".join(lines).strip()


async def _devto_key(conn) -> str | None:
    row = await fetch_one(conn, """select secret_encrypted from integrations.connections
                                   where provider = 'devto' and status = 'active' order by updated_at desc limit 1""")
    return unseal(row["secret_encrypted"]).get("api_key") if row else None


async def publish_one(conn, post: dict) -> str:
    body = clean_body(post["body"])
    platform = post["platform"]
    if platform == "devto":
        key = await _devto_key(conn)
        if not key:
            raise RuntimeError("dev.to isn't connected")
        if not post["canonical_url"]:
            raise RuntimeError("Canonical URL is empty")
        h = re.match(r"#\s+(.+)", body)
        title = h.group(1) if h else post["title"]
        async with httpx.AsyncClient(timeout=60) as http:
            r = await http.post("https://dev.to/api/articles", headers={"api-key": key}, json={"article": {
                "title": title, "body_markdown": body, "canonical_url": post["canonical_url"], "published": True,
                "tags": [t for t in (post.get("target") or "").replace("#", "").split(",") if t.strip()][:4]}})
            r.raise_for_status()
            return r.json().get("url", "")
    if platform == "reddit":
        first, _, rest = body.partition("\n")
        title, text = (first[6:].strip(), rest.strip()) if first.lower().startswith("title:") else (post["title"], body)
        res = await composio.execute(conn, "REDDIT_CREATE_REDDIT_POST", {
            "subreddit": (post.get("target") or "").replace("r/", "").strip(), "title": title[:300], "kind": "self", "text": text}, "reddit")
        if isinstance(res, dict) and res.get("success") is False:
            raise RuntimeError(str(res)[:300])
        return (res or {}).get("url") or (res or {}).get("permalink") or ""
    if platform == "hashnode":
        pubs = (await composio.execute(conn, "HASHNODE_LIST_PUBLICATIONS", {"first": 5}, "hashnode")).get("publications") or []
        if not pubs:
            raise RuntimeError("No Hashnode blog exists yet")
        res = await composio.execute(conn, "HASHNODE_PUBLISH_POST", {"publicationId": pubs[0]["id"], "title": post["title"],
                                     "contentMarkdown": body, "originalArticleURL": post["canonical_url"]}, "hashnode")
        return (res or {}).get("url", "")
    if platform in OPT_IN:
        ident = await fetch_one(conn, """select handle, mention_urn from company.social_identities
                                         where platform = %s and auto_publish order by handle limit 1""", (platform,))
        if not ident:
            raise RuntimeError(f"{platform} auto-publishing is off")
        if platform == "linkedin":
            if not (ident["mention_urn"] or "").startswith("urn:li:"):
                raise RuntimeError("LinkedIn page URN is missing (urn:li:organization:…)")
            res = await composio.execute(conn, "LINKEDIN_CREATE_LINKED_IN_POST", {
                "author": ident["mention_urn"], "commentary": body[:3000], "visibility": "PUBLIC"}, "linkedin")
            urn = (res or {}).get("id") or (res or {}).get("x-restli-id") or ""
            return f"https://www.linkedin.com/feed/update/{urn}/" if urn else ""
        res = await composio.execute(conn, "TWITTER_CREATION_OF_A_POST", {"text": body}, "twitter")
        tid = ((res or {}).get("data") or {}).get("id") or (res or {}).get("id")
        return f"https://x.com/{ident['handle'].lstrip('@')}/status/{tid}" if tid else ""
    raise RuntimeError(f"{platform} is posted by hand")


async def policy_auto(conn, action: str) -> bool:
    row = await fetch_one(conn, "select auto_approve from company.approval_policies where action = %s", (action,))
    return bool(row and row["auto_approve"])


async def approval_gate(conn, is_person: bool, status: str | None) -> str | None:
    """Status an API-key caller may set: ready/scheduled need `schedule_post` auto-approve, published needs
    `publish_post` auto-approve; otherwise the post goes to review for a person. People pass through."""
    if is_person or status is None:
        return status
    if status in ("scheduled", "ready") and not await policy_auto(conn, "schedule_post"):
        return "in_review"
    if status == "published" and not await policy_auto(conn, "publish_post"):
        return "in_review"
    return status


def may_publish(post: dict, publish_auto: bool) -> tuple[bool, str | None]:
    """The publish_post check the worker runs before posting anything."""
    if not post.get("is_clear", True):
        return False, "waiting on its blog, doc or repo"
    if not publish_auto and not post.get("approved_at"):
        return False, "waiting for a person to approve it"
    if post.get("method") not in (None, "auto"):
        return False, "this channel is posted by hand"
    return True, None


async def run(workspace_id: UUID | str) -> dict:
    posted, skipped, failed = [], [], []
    async with tenant(workspace_id) as conn:
        publish_auto = await policy_auto(conn, "publish_post")
        due = await fetch(conn, """
            select p.id, p.title, p.platform::text platform, p.body, p.target, p.canonical_url, g.is_clear, p.approved_at,
                   coalesce(p.publish_method, (select s.publish_method from content.platform_settings s
                                               where s.card = case when p.platform = 'hashnode' then 'devto' else p.platform::text end)) as method
            from content.posts p join content.post_gate g on g.post_id = p.id
            where p.status in ('ready','scheduled') and p.live_url is null
              and (p.publish_at is null or p.publish_at <= now()) and p.platform::text = any(%s)
              and (p.platform::text <> all(%s) or exists (select 1 from company.social_identities i
                                                         where i.platform = p.platform and i.auto_publish))
            order by p.publish_at nulls first""", (list(AUTOMATIC), list(OPT_IN)))
    per: dict[str, int] = {}
    for p in due:
        ok, why = may_publish(p, publish_auto)
        if not ok:
            skipped.append((p["title"], why))
            continue
        if per.get(p["platform"], 0) >= 3:
            skipped.append((p["title"], "3 posts already went out on this platform this run"))
            continue
        async with tenant(workspace_id) as conn:
            still = await fetch_one(conn, """select p.live_url, p.status::text, g.is_clear from content.posts p
                                             join content.post_gate g on g.post_id = p.id where p.id = %s for update of p""", (p["id"],))
            if not still or still["live_url"] or still["status"] not in ("ready", "scheduled") or not still["is_clear"]:
                continue
            try:
                url = await publish_one(conn, p)
                await conn.execute("""update content.posts set status = 'published', live_url = %s, published_at = now() where id = %s""",
                                   (url or None, p["id"]))
                await conn.execute("""insert into content.publish_attempts (workspace_id, post_id, connector, status)
                                      values (%s,%s,%s,'ok')""", (workspace_id, p["id"], p["platform"]))
                per[p["platform"]] = per.get(p["platform"], 0) + 1
                posted.append((p["title"], url))
            except Exception as e:
                await conn.execute("update content.posts set status = 'failed', notes = coalesce(notes || ' | ', '') || %s where id = %s",
                                   (f"Post failed: {e}"[:500], p["id"]))
                await conn.execute("""insert into content.publish_attempts (workspace_id, post_id, connector, status, error)
                                      values (%s,%s,%s,'failed',%s)""", (workspace_id, p["id"], p["platform"], str(e)[:500]))
                failed.append((p["title"], str(e)))
    return {"posted": posted, "skipped": skipped, "failed": failed}
