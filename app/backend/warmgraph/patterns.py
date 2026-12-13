"""Problems & use cases rising from live signals.

Recent signals (14 days) are grouped by the tag they matched. A tag that no problem/use-case page covers yet becomes a
candidate when it has at least MIN_SIGNALS signals, or when it rises sharply week over week. The team adds a candidate
as a problem (it gets its own page, and the tag keeps feeding that page) or dismisses it. Runs daily in the worker.
Customer-agnostic: works only from the workspace's own tags and signals.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from psycopg import AsyncConnection
from psycopg.types.json import Jsonb

from .db import fetch, fetch_one, scalar, tenant

WINDOW_DAYS = 14
MIN_SIGNALS = 3
RISE_MIN = 3          # a "sharp rise" needs at least this many this week …
RISE_FACTOR = 2.0     # … and at least twice last week's count
GROUPS = ("pain", "use_case", "adjacent", "tech", "switching", "topic")   # 'us' (mentions) and 'moment' (events) aren't problems

# Tags already covered: they come from a map problem or use case, feed a page, or share a page's or map item's name.
COVERED_SQL = """(g.origin_pain_id is not null or g.origin_use_case_id is not null
                  or exists (select 1 from content.topics t where lower(t.title) = lower(g.name))
                  or exists (select 1 from research.pains p where lower(p.name) = lower(g.name))
                  or exists (select 1 from research.use_cases u where lower(u.name) = lower(g.name))
                  or exists (select 1 from content.topic_tags x where x.tag_id = g.id))"""


def classify(signals_14d: int, last_7d: int, prev_7d: int) -> str | None:
    """Why a tag's pattern is a candidate, or None. Pure, so it is unit-tested."""
    rising = last_7d >= RISE_MIN and last_7d >= RISE_FACTOR * max(prev_7d, 1) and last_7d > prev_7d
    if rising:
        return f"Rising: {last_7d} this week, {prev_7d} the week before"
    if signals_14d >= MIN_SIGNALS:
        return f"{signals_14d} signals in {WINDOW_DAYS} days"
    return None


async def tag_patterns(conn: AsyncConnection, now: datetime | None = None) -> list[dict]:
    """Signal counts per uncovered tag over the window, with the phrases that matched and a few examples."""
    now = now or datetime.now(timezone.utc)
    since, week = now - timedelta(days=WINDOW_DAYS), now - timedelta(days=7)
    return await fetch(conn, f"""
        select g.id tag_id, g.name, g."group"::text tag_group,
               count(distinct s.id)::int signals_14d,
               count(distinct s.id) filter (where s.found_at >= %(week)s)::int last_7d,
               count(distinct s.id) filter (where s.found_at < %(week)s)::int prev_7d,
               coalesce(array_agg(distinct st.matched_phrase) filter (where st.matched_phrase is not null), '{{}}') phrases,
               coalesce((select json_agg(e order by e.found_at desc) from (
                   select s2.id, s2.title, s2.link url, s2.platform::text platform, s2.found_at
                   from signals.signals s2 join signals.signal_tags st2 on st2.signal_id = s2.id
                   where st2.tag_id = g.id and s2.found_at >= %(since)s and s2.kind = 'conversation'
                   order by s2.found_at desc limit 5) e), '[]') examples
        from signals.tags g
        join signals.signal_tags st on st.tag_id = g.id
        join signals.signals s on s.id = st.signal_id
        where s.found_at >= %(since)s and s.found_at <= %(now)s and s.kind = 'conversation'
          and g."group"::text = any(%(groups)s) and not {COVERED_SQL}
        group by g.id""", {"since": since, "week": week, "now": now, "groups": list(GROUPS)})


async def detect(conn: AsyncConnection, ws: UUID | str, now: datetime | None = None) -> dict:
    """Upsert candidates. Dismissed and added ones keep their decision; open ones get fresh counts."""
    found = refreshed = 0
    for p in await tag_patterns(conn, now):
        reason = classify(p["signals_14d"], p["last_7d"], p["prev_7d"])
        if not reason:
            continue
        kind = "use_case" if p["tag_group"] == "use_case" else "problem"
        row = await fetch_one(conn, """
            insert into research.problem_candidates (workspace_id, tag_id, name, kind, signals_14d, last_7d, prev_7d, phrases, examples, reason)
            values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
            on conflict (workspace_id, tag_id) do update set
              name = excluded.name, signals_14d = excluded.signals_14d, last_7d = excluded.last_7d, prev_7d = excluded.prev_7d,
              phrases = excluded.phrases, examples = excluded.examples, reason = excluded.reason
            where research.problem_candidates.status = 'open'
            returning (xmax = 0) inserted""",
            (ws, p["tag_id"], p["name"], kind, p["signals_14d"], p["last_7d"], p["prev_7d"], p["phrases"], Jsonb(p["examples"]), reason))
        if row:
            found += int(row["inserted"])
            refreshed += int(not row["inserted"])
    return {"new": found, "refreshed": refreshed}


async def add_as_topic(conn: AsyncConnection, ws: UUID | str, candidate_id: UUID | str, user_id: UUID | str | None,
                       kind: str | None = None, title: str | None = None) -> dict | None:
    """Create a draft problem/use-case page from a candidate; its tag keeps feeding the page's live signals."""
    c = await fetch_one(conn, "select * from research.problem_candidates where id = %s for update", (candidate_id,))
    if not c:
        return None
    if c["status"] == "added" and c["topic_id"]:
        return {"topic_id": c["topic_id"], "created": False}
    existing = await scalar(conn, "select id from content.topics where lower(title) = lower(%s) limit 1", (title or c["name"],))
    topic_id = existing or await scalar(conn, """
        insert into content.topics (workspace_id, kind, title, stage, owner_user_id, position)
        values (%s,%s,%s,'draft',%s,(select coalesce(max(position),0)+1 from content.topics)) returning id""",
        (ws, kind or c["kind"], (title or c["name"]).strip(), user_id))
    await conn.execute("insert into content.topic_tags (workspace_id, topic_id, tag_id) values (%s,%s,%s) on conflict do nothing",
                       (ws, topic_id, c["tag_id"]))
    await conn.execute("""update research.problem_candidates set status = 'added', topic_id = %s, decided_by = %s, decided_at = now()
                          where id = %s""", (topic_id, user_id, candidate_id))
    return {"topic_id": topic_id, "created": not existing}


async def dismiss(conn: AsyncConnection, candidate_id: UUID | str, user_id: UUID | str | None) -> bool:
    row = await fetch_one(conn, """update research.problem_candidates set status = 'dismissed', decided_by = %s, decided_at = now()
                                   where id = %s returning id""", (user_id, candidate_id))
    return bool(row)


async def copy_tag_signals(ws: UUID | str) -> int:
    """Signals on tags added to a page (not the map's origin links) also become problem threads, like threads_daily does."""
    from datetime import date

    from .content.threads import _d as d, competitors, keep_thread, upsert_thread

    added = 0
    async with tenant(ws) as conn:
        rows = await fetch(conn, """
            select s.id signal_id, s.link, s.title, s.platform::text platform, s.posted_at, s.found_at, array_agg(distinct x.topic_id) topic_ids
            from signals.signals s join signals.signal_tags st on st.signal_id = s.id
            join content.topic_tags x on x.tag_id = st.tag_id
            where s.status <> 'skipped' and s.kind = 'conversation' and s.found_at > now() - interval '3 days'
            group by s.id""")
        if not rows:
            return 0
        comps = await competitors(conn)
        for r in rows:
            item = {"url": r["link"], "title": r["title"], "platform": r["platform"], "opened_on": d(r["posted_at"]),
                    "last_activity_on": d(r["posted_at"]) or d(r["found_at"]), "why_it_fits": "Live signal"}
            if not keep_thread(item, date.today())[0]:
                continue
            _, new = await upsert_thread(conn, ws, item, r["topic_ids"], "live_signal", signal_id=r["signal_id"], comps=comps)
            added += int(new)
    return added


async def run(ws: UUID | str) -> str | None:
    """Daily job (runs in the threads_daily slot): detect candidates, copy page-tag signals into threads."""
    async with tenant(ws) as conn:
        r = await detect(conn, ws)
    added = await copy_tag_signals(ws)
    parts = [f"{r['new']} new problems rising from live signals"] if r["new"] else []
    if added:
        parts.append(f"{added} threads from page tags")
    return "; ".join(parts) or None
