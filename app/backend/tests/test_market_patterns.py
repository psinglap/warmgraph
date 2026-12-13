"""Problems rising from live signals, and the distribution saver keeping the team's decisions (local Postgres, no model)."""

import asyncio
import uuid
from datetime import datetime, timedelta, timezone

from warmgraph import patterns, research
from warmgraph.db import close_pools, fetch, owner, scalar, tenant


def test_classify():
    assert patterns.classify(2, 1, 1) is None
    assert patterns.classify(3, 2, 1) == "3 signals in 14 days"
    assert patterns.classify(4, 4, 0).startswith("Rising: 4 this week, 0")
    assert patterns.classify(6, 4, 2).startswith("Rising")            # twice last week
    assert patterns.classify(7, 4, 3) == "7 signals in 14 days"      # not a sharp rise
    assert patterns.classify(0, 2, 0) is None                        # too few to call a rise


def _channel(name, family="directory", comps=None, **kw):
    return {"family": family, "name": name, "url": f"https://{name.lower().replace(' ', '')}.test", "audience": kw.get("audience", "not found"),
            "audience_source": "", "region": "Global", "relevance": "H", "held_by": "neutral", "rules": "", "disclosure_required": False,
            "best_format": "", "cadence": "", "cost": "free", "method": "manual", "pick": "earn", "competitors_listed": comps or [],
            "listing_url": kw.get("listing_url", "not found"), "action": kw.get("action", "List here")}


def test_detect_add_dismiss_and_distribution_saver():
    async def run():
        tag = uuid.uuid4().hex[:6]
        async with owner() as conn:
            ws = await scalar(conn, "insert into core.workspaces (name, slug, domain) values ('Acme', %s, %s) returning id", (f"mp-{tag}", f"mp{tag}.com"))
        try:
            now = datetime.now(timezone.utc)
            async with tenant(ws) as conn:
                t_new = await scalar(conn, """insert into signals.tags (workspace_id, name, "group") values (%s,'Schema drift','pain') returning id""", (ws,))
                t_rise = await scalar(conn, """insert into signals.tags (workspace_id, name, "group") values (%s,'Cold starts','tech') returning id""", (ws,))
                t_us = await scalar(conn, """insert into signals.tags (workspace_id, name, "group") values (%s,'Mention','us') returning id""", (ws,))
                t_cov = await scalar(conn, """insert into signals.tags (workspace_id, name, "group") values (%s,'Covered','pain') returning id""", (ws,))
                await conn.execute("insert into content.topics (workspace_id, kind, title) values (%s,'problem','Covered')", (ws,))

                async def sig(n, tag_id, days_ago):
                    sid = await scalar(conn, """insert into signals.signals (workspace_id, platform, title, link, found_at) values (%s,'reddit',%s,%s,%s) returning id""",
                                       (ws, f"post {n}", f"https://r.test/{tag}/{n}", now - timedelta(days=days_ago)))
                    await conn.execute("insert into signals.signal_tags (workspace_id, signal_id, tag_id, matched_phrase) values (%s,%s,%s,%s)",
                                       (ws, sid, tag_id, "drift" if tag_id == t_new else None))
                for n, d in enumerate([1, 9, 12]):
                    await sig(f"a{n}", t_new, d)
                for n in range(3):
                    await sig(f"b{n}", t_rise, 1)
                for n in range(5):
                    await sig(f"c{n}", t_us, 1)
                    await sig(f"d{n}", t_cov, 1)
                await sig("old", t_new, 30)                                    # outside the window

                r = await patterns.detect(conn, ws)
                assert r == {"new": 2, "refreshed": 0}
                cands = {c["name"]: c for c in await fetch(conn, "select * from research.problem_candidates")}
                assert set(cands) == {"Schema drift", "Cold starts"}            # 'us' tags and covered tags aren't candidates
                assert cands["Schema drift"]["signals_14d"] == 3 and cands["Schema drift"]["phrases"] == ["drift"]
                assert len(cands["Schema drift"]["examples"]) == 3 and cands["Cold starts"]["reason"].startswith("Rising")

                added = await patterns.add_as_topic(conn, ws, cands["Schema drift"]["id"], None)
                assert added["created"] and await scalar(conn, "select count(*) from content.topic_tags where topic_id = %s", (added["topic_id"],)) == 1
                assert await patterns.dismiss(conn, cands["Cold starts"]["id"], None)
                await sig("a9", t_rise, 0)
                r = await patterns.detect(conn, ws)                             # decisions stick; the added tag is now covered
                assert r == {"new": 0, "refreshed": 0}
                assert await scalar(conn, "select status from research.problem_candidates where id = %s", (cands["Cold starts"]["id"],)) == "dismissed"

                # distribution: listing platforms with evidence; re-runs keep rows the team acted on
                await research.save_distribution(conn, ws, {"channels": [
                    _channel("Stack Hub", comps=[{"name": "Kafka", "url": "https://stackhub.test/kafka"}, {"name": "NATS", "url": "not found"}],
                             listing_url="https://stackhub.test/submit"),
                    _channel("Awesome Streaming", family="awesome_list", action="Submit to awesome-list"),
                    _channel("r/dataengineering", family="community", audience="~250K members", action="Answer questions"),
                    _channel("Stack Hub", comps=[])], "moments": [], "gaps": []})
                rows = {r["name"]: r for r in await fetch(conn, "select * from research.distribution_channels")}
                assert set(rows) == {"Stack Hub", "Awesome Streaming", "r/dataengineering"}      # duplicate names are skipped
                hub = rows["Stack Hub"]
                assert hub["competitors_listed"] == ["Kafka"] and hub["listing_evidence"] == [{"competitor": "Kafka", "url": "https://stackhub.test/kafka"}]
                assert hub["listing_url"] == "https://stackhub.test/submit" and hub["status"] == "suggested"
                assert rows["Awesome Streaming"]["family"] == "directory" and rows["Awesome Streaming"]["listing_kind"] == "awesome_list"
                assert rows["r/dataengineering"]["audience_size"] == 250000 and rows["r/dataengineering"]["listing_kind"] is None
                await conn.execute("update research.distribution_channels set status = 'listed', listed_url = 'https://stackhub.test/acme' where id = %s", (hub["id"],))
                await research.save_distribution(conn, ws, {"channels": [_channel("stack hub", comps=[{"name": "Redpanda", "url": "https://stackhub.test/rp"}])],
                                                            "moments": [], "gaps": []})
                rows = await fetch(conn, "select * from research.distribution_channels")
                assert len(rows) == 1 and rows[0]["id"] == hub["id"] and rows[0]["status"] == "listed"
                assert rows[0]["listed_url"] == "https://stackhub.test/acme" and rows[0]["competitors_listed"] == ["Redpanda"]
        finally:
            async with owner() as conn:
                await conn.execute("delete from core.workspaces where id = %s", (ws,))
            await close_pools()
    asyncio.run(run())
