"""Problems & use cases: one topic per solved/partly-solved problem (market map 02) and per pitch-now or
design-partner use case (04). The topic holds the Blog/Doc/Code links every post and thread follows.
"""

from __future__ import annotations

from uuid import UUID

from psycopg import AsyncConnection

from ..db import fetch, fetch_one
from .links import KINDS, fill_markers, replace_link

STAGES = ("draft", "ready_for_content", "content_in_progress", "in_review", "ready_to_go_live", "live")
LINK_FIELDS = ("blog_url", "doc_url", "code_url", "preview_url", "brief_url")
LIVE_FIELDS = ("blog_live", "doc_live", "code_live")


async def sync_topics(conn: AsyncConnection, ws: UUID | str) -> dict:
    """Create a topic for every qualifying pain and use case that has none. Never edits or deletes existing topics
    (titles, stages and links are the team's), so it is safe to run any time."""
    pains = await fetch(conn, """
        insert into content.topics (workspace_id, kind, pain_id, title, core_message, position)
        select %s, 'problem', p.id, p.name, f.our_answer,
               coalesce((select max(position) from content.topics), 0) + row_number() over (order by p.fit, p.name)
        from research.pains p left join research.pain_fixes f on f.pain_id = p.id
        where p.fit in ('solved','partly')
          and not exists (select 1 from content.topics t where t.pain_id = p.id)
        on conflict do nothing returning id""", (ws,))
    ucs = await fetch(conn, """
        insert into content.topics (workspace_id, kind, use_case_id, title, core_message, position)
        select %s, 'use_case', u.id, u.name, u.job,
               coalesce((select max(position) from content.topics), 0) + row_number() over (order by u.tier, u.name)
        from research.use_cases u
        where u.tier in ('pitch_now','design_partner')
          and not exists (select 1 from content.topics t where t.use_case_id = u.id)
        on conflict do nothing returning id""", (ws,))
    return {"created": len(pains) + len(ucs), "problems": len(pains), "use_cases": len(ucs)}


async def propagate_links(conn: AsyncConnection, old: dict, new: dict) -> dict:
    """A topic link moved or went live: update every connected post (post_link, and the URL inside unpublished
    post text) and every thread draft, the same moment."""
    posts_changed = threads_changed = 0
    for kind in KINDS:
        o, n, live = old.get(f"{kind}_url"), new.get(f"{kind}_url"), bool(new.get(f"{kind}_live"))
        if o != n:
            rows = await fetch(conn, """select id, body, status::text from content.posts
                                        where topic_id = %s and links_to = %s""", (new["id"], kind))
            for p in rows:
                body = p["body"]
                if p["status"] != "published" and o and n:
                    body = body.replace(o, n)
                await conn.execute("update content.posts set post_link = %s, body = %s, link_ok = null, link_checked_at = null where id = %s",
                                   (n, body, p["id"]))
                posts_changed += 1
        if o != n or old.get(f"{kind}_live") != new.get(f"{kind}_live"):
            threads = await fetch(conn, """select t.id, t.draft_comment from content.threads t
                                           join content.thread_topics tt on tt.thread_id = t.id
                                           where tt.topic_id = %s and t.status not in ('posted','skipped')
                                             and t.draft_comment is not null""", (new["id"],))
            for t in threads:
                d = replace_link(t["draft_comment"], o, n, kind, live)
                if live:
                    d = fill_markers(d, new)
                if d != t["draft_comment"]:
                    await conn.execute("update content.threads set draft_comment = %s where id = %s", (d, t["id"]))
                    threads_changed += 1
    return {"posts": posts_changed, "threads": threads_changed}


async def on_blog_live(conn: AsyncConnection, topic: dict) -> int:
    """Blog just went live: waiting threads move to review with their markers filled; the topic moves to Live."""
    rows = await fetch(conn, """select t.id, t.draft_comment from content.threads t
                                join content.thread_topics tt on tt.thread_id = t.id
                                where tt.topic_id = %s and t.status = 'waiting_for_blog'""", (topic["id"],))
    for t in rows:
        await conn.execute("update content.threads set status = 'to_review', draft_comment = %s where id = %s",
                           (fill_markers(t["draft_comment"], topic) if t["draft_comment"] else None, t["id"]))
    await conn.execute("update content.topics set stage = 'live' where id = %s", (topic["id"],))
    return len(rows)


async def update_topic(conn: AsyncConnection, topic_id: UUID | str, fields: dict) -> dict | None:
    """Apply edits; link changes propagate, a newly live blog releases the threads waiting on it."""
    old = await fetch_one(conn, "select * from content.topics where id = %s for update", (topic_id,))
    if not old:
        return None
    fields = {k: v for k, v in fields.items() if k in ("title", "stage", "core_message", "owner_user_id", "position", *LINK_FIELDS, *LIVE_FIELDS)}
    for k in LINK_FIELDS:
        if k in fields:
            fields[k] = (fields[k] or "").strip() or None
    for kind in KINDS:                               # a changed or cleared URL isn't known to be live any more
        if f"{kind}_url" in fields and fields[f"{kind}_url"] != old[f"{kind}_url"] and f"{kind}_live" not in fields:
            fields[f"{kind}_live"] = False
        if f"{kind}_live" in fields and not (fields.get(f"{kind}_url", old[f"{kind}_url"])):
            fields[f"{kind}_live"] = False
    if fields:
        await conn.execute(f"update content.topics set {', '.join(f'{k} = %s' for k in fields)} where id = %s",
                           (*fields.values(), topic_id))
    new = await fetch_one(conn, "select * from content.topics where id = %s", (topic_id,))
    assert new is not None
    changed = await propagate_links(conn, old, new)
    if new["blog_live"] and not old["blog_live"]:
        changed["released_threads"] = await on_blog_live(conn, new)
    return {"topic": new, "changed": changed}
