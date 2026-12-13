"""Live run: start every agent for the workspace's URL and watch what each one creates. Drafts only."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel

from ... import live_run
from ...auth import Context, Ctx

router = APIRouter(tags=["run"])


class RunIn(BaseModel):
    url: str | None = None


def _clean_url(url: str | None) -> str | None:
    if not url or not url.strip():
        return None
    u = url.strip()
    host = live_run._host(u)
    if not host or "." not in host or " " in host:
        raise HTTPException(400, "Enter a website, e.g. acme.com")
    return u if "://" in u else "https://" + u


@router.post("/run")
async def start_run(body: RunIn, bg: BackgroundTasks, c: Ctx = Context):
    """Start a live run (the one in progress is returned instead of starting a second). `url` updates the workspace website."""
    c.need("draft")
    run_id, created = await live_run.start(c.workspace_id, c.user_id, _clean_url(body.url))
    if created:
        bg.add_task(live_run.run_live, c.workspace_id, run_id)
    return {"run_id": run_id, "started": created}


@router.get("/run/latest")
async def latest_run(c: Ctx = Context):
    """The newest run, every agent in run order with status, elapsed time, counts and the newest items it created."""
    return await live_run.latest(c.workspace_id)


@router.get("/run/menu")
async def menu(c: Ctx = Context):
    """Left-menu badges: new signals, drafts in review per content channel, and whether a live run is going."""
    return await live_run.menu_counts(c.workspace_id)
