"""Composio: per-workspace connected accounts for Reddit, Hashnode, YouTube and others (same calls as hub.py)."""

from __future__ import annotations

import httpx
from psycopg import AsyncConnection

from ..config import settings
from ..crypto import unseal
from ..db import fetch_one

API = "https://backend.composio.dev/api/v3.1"


class ComposioNotConnected(RuntimeError):
    pass


async def _key(conn: AsyncConnection) -> str:
    row = await fetch_one(conn, """select secret_encrypted from integrations.connections
                                   where provider = 'composio' and status = 'active' order by updated_at desc limit 1""")
    key = unseal(row["secret_encrypted"]).get("api_key", "") if row else ""
    key = key or settings().composio_api_key
    if not key:
        raise ComposioNotConnected("Connect Composio in Settings to post to Reddit and Hashnode.")
    return key


async def execute(conn: AsyncConnection, slug: str, args: dict, toolkit: str) -> dict:
    key = await _key(conn)
    async with httpx.AsyncClient(timeout=120, headers={"x-api-key": key, "Accept": "application/json"}) as http:
        r = await http.get(f"{API}/connected_accounts", params={"toolkit_slugs": toolkit, "statuses": "ACTIVE", "limit": 20})
        r.raise_for_status()
        items = sorted(r.json().get("items") or [], key=lambda a: a.get("updated_at") or "", reverse=True)
        if not items:
            raise ComposioNotConnected(f"No active Composio connection for {toolkit}.")
        r = await http.post(f"{API}/tools/execute/{slug}", json={"connected_account_id": items[0]["id"], "arguments": args})
        r.raise_for_status()
        res = r.json()
    if not res.get("successful"):
        raise RuntimeError(f"{slug} failed: {res.get('error')}")
    data = res.get("data") or {}
    return data.get("data", data) if isinstance(data, dict) else data
