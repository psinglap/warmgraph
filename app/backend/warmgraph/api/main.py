"""Warmgraph API. Run: uv run uvicorn warmgraph.api.main:app --reload --port 8000"""

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from ..config import settings
from ..db import close_pools, open_pools
from .routes import accounts, content, events, extension, signals, workspace

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(_: FastAPI):
    await open_pools()
    yield
    await close_pools()


app = FastAPI(title="Warmgraph API", version="0.1.0", lifespan=lifespan,
              description="Find signals, respond, publish. Every route is scoped to the workspace in X-Workspace-Id.")
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings().cors_origins.split(",")],
                   allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

for r in (workspace.router, signals.router, accounts.router, content.router, extension.router, events.router):
    app.include_router(r, prefix="/v1")
from .routes import brand as brand_routes, network as network_routes  # noqa: E402
for r in (brand_routes.router, network_routes.router):
    app.include_router(r, prefix="/v1")
from .routes import hub as hub_routes  # noqa: E402
app.include_router(hub_routes.router, prefix="/v1")
from .routes import run as run_routes  # noqa: E402
app.include_router(run_routes.router, prefix="/v1")
from .routes import market as market_routes  # noqa: E402
app.include_router(market_routes.router, prefix="/v1")


@app.get("/health")
async def health():
    return {"ok": True}
