import asyncio

from warmgraph import digests
from warmgraph.db import close_pools, owner, scalar
from warmgraph.mcp_server import mcp


def test_digest_texts_build_for_seeded_workspace():
    async def run():
        async with owner() as conn:
            ws = await scalar(conn, "select id from core.workspaces where slug = 'demo-workspace'")
        if not ws:
            await close_pools()
            return None
        out = {k: await digests.send(ws, k) for k in ("morning", "signals", "live_today")}
        await close_pools()
        return out
    out = asyncio.run(run())
    if out is None:
        return  # seed not loaded; nothing to check
    assert out["morning"]["text"].startswith("📊 *Daily digest")
    assert out["signals"]["text"].startswith("📡 *Live signals")
    assert "Live today" in out["live_today"]["text"]
    # no Slack connected locally: written as a preview, never claimed as sent
    assert all(v["status"] in ("preview", "already sent today") for v in out.values())
    for v in out.values():
        assert " cards" not in v["text"] and " rows" not in v["text"]


def test_mcp_exposes_tools():
    tools = {t.name for t in asyncio.run(mcp.list_tools())}
    assert {"today", "get_pending_work", "save_draft_reply", "skip_signal", "mark_engaged", "account_brief",
            "save_outreach_draft", "create_post_draft", "schedule_post", "get_market_map"} <= tools
