"""Scheduler worker: runs each workspace's jobs at the times in ops.schedules (workspace timezone).

Run: uv run python -m warmgraph.worker
One process is enough to start; jobs run one workspace at a time per job type, and every run is logged
in ops.job_runs (the status log). On Railway this is its own service.
"""

from __future__ import annotations

import asyncio
import logging
import traceback
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from croniter import croniter

from . import digests
from .content import publisher, stats
from .db import fetch, owner, scalar, open_pools
from .signals import engine

log = logging.getLogger("warmgraph.worker")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


async def _signals(ws):
    s = await engine.run_daily(ws)
    d = await digests.send(ws, "signals")
    return f"{s['kept']} kept of {s['candidates']} candidates, {s['drafted']} drafted; digest {d['status']}"


async def _stats(ws):
    s = await stats.run(ws)
    d = await digests.send(ws, "morning")
    return f"updated {s['updated']}; lagging {s['lagging']}; digest {d['status']}"


async def _posting(ws):
    r = await publisher.run(ws)
    return f"posted {len(r['posted'])}, skipped {len(r['skipped'])}, failed {len(r['failed'])}"


async def _live(ws):
    return (await digests.send(ws, "live_today"))["status"]


async def _assets(ws):
    return f"{await stats.check_assets(ws)} assets changed"


JOBS = {"signals_daily": _signals, "stats_daily": _stats, "posting": _posting, "live_today": _live, "asset_check": _assets}


async def _threads(ws):  # live signals on a problem/use case → its problem threads
    from .content import threads
    from . import patterns
    r = await threads.copy_live_signals(ws)
    rising = await patterns.run(ws)  # problems rising from live-signal patterns (Problems & use cases page)
    return "; ".join(x for x in (f"{r['added']} new threads from live signals" if r["added"] else None, rising) if x) or None


async def _golive(ws):  # reports only when a blog, doc or repo changed
    from .content import golive
    return await golive.run(ws)


JOBS.update({"threads_daily": _threads, "golive_check": _golive})


async def due_jobs(now_utc: datetime, window: timedelta) -> list[dict]:
    async with owner() as conn:
        rows = await fetch(conn, "select workspace_id, job::text, cron, timezone from ops.schedules where enabled")
        due = []
        for r in rows:
            tz = ZoneInfo(r["timezone"] or "UTC")
            local_now = now_utc.astimezone(tz)
            prev = croniter(r["cron"], local_now).get_prev(datetime)
            if local_now - prev > window:
                continue
            already = await scalar(conn, """select 1 from ops.job_runs where workspace_id = %s and job = %s and scheduled_for = %s""",
                                   (r["workspace_id"], r["job"], prev))
            if not already:
                due.append({**r, "scheduled_for": prev})
    return due


async def run_job(item: dict) -> None:
    ws, job = item["workspace_id"], item["job"]
    async with owner() as conn:
        run_id = await scalar(conn, """insert into ops.job_runs (workspace_id, job, scheduled_for, started_at, status)
                                       values (%s,%s,%s,now(),'running') returning id""", (ws, job, item["scheduled_for"]))
    try:
        summary = await JOBS[job](ws)
        status, err = "done", None
    except Exception as e:
        summary, status, err = None, "failed", "".join(traceback.format_exception_only(e))[:2000]
        log.exception("job %s failed for %s", job, ws)
    async with owner() as conn:
        await conn.execute("update ops.job_runs set finished_at = now(), status = %s, summary = %s, error = %s where id = %s",
                           (status, summary, err, run_id))
    log.info("%s %s: %s", job, ws, summary or err)


async def main() -> None:
    await open_pools()
    log.info("worker started")
    while True:
        try:
            for item in await due_jobs(datetime.now(ZoneInfo("UTC")), timedelta(minutes=10)):
                if item["job"] in JOBS:
                    await run_job(item)
        except Exception:
            log.exception("scheduler loop error")
        await asyncio.sleep(60)


if __name__ == "__main__":
    asyncio.run(main())
