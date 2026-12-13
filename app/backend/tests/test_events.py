import asyncio
import uuid

from warmgraph import events
from warmgraph.db import close_pools, fetch, owner, scalar, tenant


def test_luma_pipeline():
    async def run():
        tag = uuid.uuid4().hex[:6]
        async with owner() as conn:
            ws = await scalar(conn, "insert into core.workspaces (name, slug, domain) values ('T', %s, %s) returning id", (f"t-{tag}", f"t{tag}.com"))
        entries = [
            {"event": {"api_id": f"a-{tag}", "name": "Past meetup", "url": f"past-{tag}", "start_at": "2026-01-01T01:00:00Z",
                       "end_at": "2026-01-01T03:00:00Z", "show_guest_list": True}, "guest_info": {"approval_status": "approved"}},
            {"event": {"api_id": f"b-{tag}", "name": "Hidden list", "url": f"hidden-{tag}", "start_at": "2026-01-02T01:00:00Z",
                       "end_at": "2026-01-02T03:00:00Z", "show_guest_list": False}, "guest_info": {"approval_status": "approved"}},
            {"event": {"api_id": f"c-{tag}", "name": "Future", "url": f"future-{tag}", "start_at": "2099-01-01T01:00:00Z",
                       "end_at": "2099-01-01T03:00:00Z", "show_guest_list": True}, "guest_info": {"approval_status": "approved"}},
        ]
        r = await events.ingest_events(ws, entries)
        assert r == {"events": 3, "guest_lists_queued": 1}          # only the past event with a visible list
        assert (await events.ingest_events(ws, entries))["guest_lists_queued"] == 0   # never queued twice
        async with tenant(ws) as conn:
            ev_id = await scalar(conn, "select id from engage.events where external_id = %s", (f"a-{tag}",))
        g = await events.ingest_guests(ws, str(ev_id), [
            {"user": {"name": "Ana", "linkedin_handle": f"ana-{tag}", "bio_short": "Platform lead at Globex"}},
            {"user": {"name": "Ana again", "linkedin_handle": f"ana-{tag}"}},          # same LinkedIn = same person
            {"user": {"first_name": "Bo", "last_name": "Li"}},
        ])
        assert g["attendees"] == 2
        async with tenant(ws) as conn:
            pid = await scalar(conn, "select id from crm.people where linkedin_url = %s", (f"https://www.linkedin.com/in/ana-{tag}",))
            acc = await events.attendee_to_account(conn, ws, pid, "Globex", f"globex-{tag}.com")
            acts = await fetch(conn, "select type::text, summary from crm.activities where account_id = %s", (acc,))
        assert acts == [{"type": "event_attended", "summary": "Both attended Past meetup"}]
        async with owner() as conn:
            await conn.execute("delete from core.workspaces where id = %s", (ws,))
        await close_pools()
    asyncio.run(run())
