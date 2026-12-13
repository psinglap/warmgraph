"""Warm network (10 · relationships) in Warmgraph's own CRM, plus the Notion import helper.

Raw exports are never stored or returned; only counts and the top people per account leave these routes, and no
route here returns an email address.
"""

from __future__ import annotations

from typing import Literal
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ... import network
from ...auth import Context, Ctx
from ...db import fetch, tenant

router = APIRouter(tags=["network"])

MAX_CSV = 15_000_000


def _member(c: Ctx) -> UUID:
    c.need("draft")
    if c.user_id is None:
        raise HTTPException(403, "Connections belong to a person: upload them signed in, not with an API key.")
    return c.user_id


class ConnectionsIn(BaseModel):
    csv: str = Field(min_length=1, max_length=MAX_CSV)


@router.post("/network/import")
async def import_connections(body: ConnectionsIn, c: Ctx = Context):
    """Upload your own LinkedIn connections export (Connections.csv). Each connection stays yours."""
    uid = _member(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        try:
            return await network.import_connections(conn, c.workspace_id, uid, body.csv)
        except ValueError as e:
            raise HTTPException(400, str(e))


@router.get("/network")
async def network_summary(c: Ctx = Context):
    """Per account: people with a warm path, counts per team member and the top ~8 people. No emails."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await network.summary(conn)


@router.get("/network/imports")
async def list_imports(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select i.id, i.rows, i.matched, i.imported_at, i.source, u.name member_name,
                                    (i.member_user_id = %s) mine
                                    from crm.network_imports i join core.users u on u.id = i.member_user_id
                                    order by i.imported_at desc limit 50""", (c.user_id,))


@router.delete("/network/mine")
async def remove_my_connections(c: Ctx = Context):
    """Remove every connection you uploaded (the people stay in the CRM, without your warm path)."""
    uid = _member(c)
    async with tenant(c.workspace_id, c.user_id) as conn:
        n = await fetch(conn, "delete from crm.network_connections where member_user_id = %s returning 1", (uid,))
    return {"removed": len(n)}


@router.get("/network/matches")
async def list_matches(c: Ctx = Context, status: Literal["pending", "confirmed", "rejected"] = "pending", limit: int = 300):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await network.review_list(conn, status, min(limit, 1000))


class ReviewIn(BaseModel):
    ids: list[UUID] = Field(min_length=1, max_length=2000)
    status: Literal["confirmed", "rejected", "pending"]


@router.post("/network/matches/review")
async def review_matches(body: ReviewIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        n = await network.review(conn, [str(i) for i in body.ids], body.status, c.user_id)
    return {"updated": n}


@router.get("/accounts/{account_id}/warm-paths")
async def warm_paths(account_id: UUID, c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await network.warm_paths(conn, account_id)


# ─────────────────────────────────────────────────────────── Notion import helper

class NotionInspectIn(BaseModel):
    token: str
    url: str


@router.post("/import/notion/inspect", tags=["settings"])
async def notion_inspect(body: NotionInspectIn, c: Ctx = Context):
    """Read a database's columns so the user can map them. The token is used once and not stored."""
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can import")
    from ...connectors.notion_import import FIELDS, inspect
    try:
        d = await inspect(body.token, body.url)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except httpx.HTTPStatusError as e:
        raise HTTPException(400, f"Notion refused the request ({e.response.status_code}). Share the database with your integration.")
    d["fields"] = {k: [{"key": f, "label": lbl} for f, (lbl, _) in v.items()] for k, v in FIELDS.items()}
    return d
