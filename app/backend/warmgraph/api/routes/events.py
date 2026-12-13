"""Events (Luma) and their attendees: who to follow up with."""

from __future__ import annotations

from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

from ... import events as ev
from ...auth import Context, Ctx
from ...db import fetch, fetch_one, tenant

router = APIRouter(tags=["events"])


@router.get("/events")
async def list_events(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select e.id, e.name, e.url, e.starts_at, e.city, e.is_virtual, e.registration_status, e.guest_list_visible,
               e.guest_count, e.scanned_at,
               (select count(*)::int from engage.event_attendees a where a.event_id = e.id) attendees,
               (select count(*)::int from engage.event_attendees a where a.event_id = e.id and a.status = 'judged') good_fits
               from engage.events e order by e.starts_at desc nulls last limit 200""")


@router.get("/events/attendees")
async def attendees(c: Ctx = Context, status: str = "judged,queued", event_id: UUID | None = None):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select a.event_id, e.name event, e.starts_at, a.person_id, p.full_name, p.title, p.topic bio,
               p.linkedin_url, a.status::text, a.icp_score, a.icp_reason, p.account_id, acc.name account_name
               from engage.event_attendees a join crm.people p on p.id = a.person_id join engage.events e on e.id = a.event_id
               left join crm.accounts acc on acc.id = p.account_id
               where a.status = any(%s::engage.attendee_status[]) and (%s::uuid is null or a.event_id = %s)
               order by a.icp_score desc nulls last, e.starts_at desc limit 300""", (status.split(","), event_id, event_id))


class ToAccountIn(BaseModel):
    company: str
    domain: str | None = None


@router.post("/events/attendees/{person_id}/account")
async def to_account(person_id: UUID, body: ToAccountIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if not await fetch_one(conn, "select 1 from crm.people where id = %s", (person_id,)):
            raise HTTPException(404, "Person not found")
        acc = await ev.attendee_to_account(conn, c.workspace_id, person_id, body.company.strip(), (body.domain or "").strip().lower() or None)
    return {"account_id": acc}


@router.post("/events/judge")
async def judge(bg: BackgroundTasks, c: Ctx = Context):
    c.need("draft")
    return await ev.judge_attendees(c.workspace_id)
