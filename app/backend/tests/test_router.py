import asyncio
import json
import uuid

from warmgraph.crypto import seal
from warmgraph.db import close_pools, owner, scalar, tenant
from warmgraph.llm.router import _routes


def test_open_models_first_until_claude_key_added():
    async def run():
        tag = uuid.uuid4().hex[:6]
        async with owner() as conn:
            ws = await scalar(conn, "insert into core.workspaces (name, slug, domain) values ('R', %s, %s) returning id", (f"r-{tag}", f"r{tag}.com"))
        try:
            async with tenant(ws) as conn:
                assert [r["provider"] for r in await _routes(conn, ws, "draft")][:2] == ["groq", "cerebras"]
                await conn.execute("""insert into integrations.connections (workspace_id, provider, label, secret_encrypted, is_byok)
                                      values (%s, 'anthropic', 'test', %s, true)""", (ws, seal({"api_key": "sk-ant-test"})))
                assert (await _routes(conn, ws, "draft"))[0]["provider"] == "anthropic"
        finally:
            async with owner() as conn:
                await conn.execute("delete from core.workspaces where id = %s", (ws,))
            await close_pools()
    asyncio.run(run())
