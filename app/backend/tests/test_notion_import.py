"""Generic Notion import: rows mapped by the user's column choices, select values read by meaning."""

import uuid

import psycopg

from warmgraph.config import settings


async def test_import_bundle_generic_values():
    from warmgraph.connectors.notion_import import import_bundle
    from warmgraph.db import close_pools, fetch, tenant
    tag = uuid.uuid4().hex[:6]
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        ws = conn.execute("insert into core.workspaces (name, slug, website_url, domain) values (%s,%s,%s,%s) returning id",
                          ("N", f"notn-{tag}", f"https://notn-{tag}.dev", f"notn-{tag}.dev")).fetchone()[0]
    bundle = {
        "tags": [{"ref": "t1", "name": "Slow sync", "group": "🔥 Problems", "priority": "🔴 High", "phrases": "sync is slow, sync lag",
                  "platforms": ["Reddit", "Hacker News"], "active": True}],
        "signals": [{"title": "Sync lag again", "link": f"https://news.ycombinator.com/item?id={tag}", "platform": "HN",
                     "tags": ["t1"], "relevance": "High fit", "status": "Replied", "draft": "Try batching."}],
        "posts": [{"title": "Launch post", "platform": "LinkedIn page", "status": "Ready to go live", "impressions": "120"}],
        "assets": [{"title": "Docs home", "url": "https://docs.example", "kind": "Docs"}],
    }
    try:
        counts = await import_bundle(ws, bundle)
        assert counts == {"tags": 1, "signals": 1, "drafts": 1, "posts": 1, "assets": 1}
        async with tenant(ws) as conn:
            t = (await fetch(conn, 'select "group"::text g, priority::text p from signals.tags'))[0]
            assert t == {"g": "pain", "p": "high"}
            assert {r["platform"] for r in await fetch(conn, "select platform::text from signals.tag_platforms")} == {"reddit", "hacker_news"}
            s = (await fetch(conn, "select platform::text, relevance::text, status::text from signals.signals"))[0]
            assert s == {"platform": "hacker_news", "relevance": "high", "status": "engaged"}
            p = (await fetch(conn, "select platform::text, status::text from content.posts"))[0]
            assert p == {"platform": "linkedin", "status": "ready"}
            assert (await fetch(conn, "select kind::text from company.assets"))[0]["kind"] == "doc"
    finally:
        await close_pools()
        with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
            conn.execute("delete from core.workspaces where id = %s", (ws,))
