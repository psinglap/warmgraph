"""Browser extension: pairing, heartbeat, task leasing and results.

The extension runs in the user's own logged-in Chrome and does what no free cloud API can: keyword search
on X and LinkedIn (read-only; it never posts, likes or follows). Pairing: the user clicks "Pair browser"
in Settings, gets a one-time code, pastes it in the extension, which exchanges it for a device token.
"""

from __future__ import annotations

import secrets
from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Header, HTTPException
from pydantic import BaseModel

from ... import events
from ...auth import Context, Ctx
from ...crypto import hash_token
from ...db import fetch, fetch_one, owner, scalar, tenant
from ...signals.adapters import Candidate, FetchResult
from ...signals.engine import run_daily

router = APIRouter(tags=["extension"])


@router.post("/extension/pairing-code")
async def pairing_code(c: Ctx = Context):
    """Shown once in Settings; valid until used."""
    code = secrets.token_hex(4).upper()
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("insert into integrations.devices (workspace_id, user_id, pairing_code_hash) values (%s,%s,%s)",
                           (c.workspace_id, c.user_id, hash_token("pair:" + code)))
    return {"code": code}


class PairIn(BaseModel):
    code: str
    version: str | None = None


@router.post("/extension/pair")
async def pair(body: PairIn):
    token = "wgd_" + secrets.token_urlsafe(32)
    async with owner() as conn:
        dev = await fetch_one(conn, """update integrations.devices set pairing_code_hash = %s, version = %s, last_heartbeat_at = now()
                                       where pairing_code_hash = %s returning id, workspace_id""",
                              (hash_token(token), body.version, hash_token("pair:" + body.code.strip().upper())))
    if not dev:
        raise HTTPException(400, "That code didn't work. Create a new one in Warmgraph → Settings → Browser.")
    return {"device_token": token, "workspace_id": dev["workspace_id"]}


async def _device(authorization: str) -> dict:
    tok = authorization.removeprefix("Bearer ").strip()
    if not tok.startswith("wgd_"):
        raise HTTPException(401, "Pair the extension first")
    async with owner() as conn:
        d = await fetch_one(conn, "select id, workspace_id from integrations.devices where pairing_code_hash = %s", (hash_token(tok),))
    if not d:
        raise HTTPException(401, "This browser was unpaired")
    return d


class HeartbeatIn(BaseModel):
    x_ok: bool | None = None
    linkedin_ok: bool | None = None
    luma_ok: bool | None = None
    version: str | None = None


@router.post("/extension/heartbeat")
async def heartbeat(body: HeartbeatIn, authorization: str = Header(default="")):
    d = await _device(authorization)
    async with tenant(d["workspace_id"]) as conn:
        await conn.execute("""update integrations.devices set last_heartbeat_at = now(), x_ok = %s, linkedin_ok = %s, luma_ok = %s,
                              version = coalesce(%s, version) where id = %s""",
                           (body.x_ok, body.linkedin_ok, body.luma_ok, body.version, d["id"]))
        pending = await scalar(conn, "select count(*) from integrations.browser_tasks where status = 'queued'")
    return {"pending": pending}


@router.post("/extension/lease")
async def lease(authorization: str = Header(default="")):
    """Hand out one queued task for 10 minutes."""
    d = await _device(authorization)
    async with tenant(d["workspace_id"]) as conn:
        await conn.execute("""update integrations.browser_tasks set status = 'queued', device_id = null
                              where status = 'leased' and lease_expires_at < now() and attempts < 3""")
        t = await fetch_one(conn, """update integrations.browser_tasks set status = 'leased', device_id = %s, attempts = attempts + 1,
                              lease_expires_at = now() + interval '10 minutes'
                              where id = (select id from integrations.browser_tasks where status = 'queued'
                                          order by created_at limit 1 for update skip locked)
                              returning id, kind::text, payload""", (d["id"],))
    return t or {}


class ResultItem(BaseModel):
    link: str
    title: str
    text: str = ""
    author: str | None = None
    likes: int | None = None
    replies: int | None = None
    views: int | None = None
    posted_at: datetime | None = None


class ResultsIn(BaseModel):
    task_id: UUID
    items: list[ResultItem] = []
    raw: list[dict] = []          # Luma feed entries / guest-list entries, passed through as Luma returns them
    error: str | None = None


@router.post("/extension/results")
async def results(body: ResultsIn, bg: BackgroundTasks, authorization: str = Header(default="")):
    d = await _device(authorization)
    async with tenant(d["workspace_id"]) as conn:
        t = await fetch_one(conn, "select kind::text, payload from integrations.browser_tasks where id = %s and device_id = %s", (body.task_id, d["id"]))
        if not t:
            raise HTTPException(404, "Unknown task")
        await conn.execute("update integrations.browser_tasks set status = %s, error = %s, updated_at = now() where id = %s",
                           ("failed" if body.error else "done", body.error, body.task_id))
    platform = {"x_search": "x", "linkedin_search": "linkedin"}.get(t["kind"])
    if platform and body.items:
        # X likes / LinkedIn reactions -> score, replies / comments -> comments (the traction rules read these).
        liked, replied = ("reactions", "comments") if platform == "linkedin" else ("likes", "replies")
        cands = [Candidate(platform=platform, link=i.link, title=i.title[:200], text=i.text[:1500], author=i.author,
                           score=i.likes, comments=i.replies, views=i.views, posted_at=i.posted_at,
                           engagement=" · ".join(x for x in (f"{i.likes} {liked}" if i.likes is not None else "",
                                                             f"{i.replies} {replied}" if i.replies is not None else "") if x))
                 for i in body.items]
        bg.add_task(run_daily, d["workspace_id"], [FetchResult(platform, cands)])
    if t["kind"] == "luma_sync" and body.raw:
        bg.add_task(events.ingest_events, d["workspace_id"], body.raw)
    if t["kind"] == "luma_guests" and body.raw:
        async def guests_then_judge():
            await events.ingest_guests(d["workspace_id"], t["payload"]["event_id"], body.raw)
            await events.judge_attendees(d["workspace_id"])
        bg.add_task(guests_then_judge)
    return {"received": len(body.items) or len(body.raw)}


@router.get("/extension/devices")
async def devices(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select id, version, last_heartbeat_at, x_ok, linkedin_ok, luma_ok, created_at from integrations.devices
                                    where last_heartbeat_at is not null order by last_heartbeat_at desc""")
