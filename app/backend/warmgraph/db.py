"""Postgres access.

Every request and job runs inside `tenant(workspace_id)`, which opens a transaction and sets
`app.workspace_id`, so row-level security limits every query to that workspace.
"""

from contextlib import asynccontextmanager
from typing import Any, AsyncIterator
from uuid import UUID

from psycopg import AsyncConnection
from psycopg.rows import dict_row
from psycopg_pool import AsyncConnectionPool

from .config import settings

_pool: AsyncConnectionPool | None = None
_owner_pool: AsyncConnectionPool | None = None


async def open_pools() -> None:
    global _pool, _owner_pool
    if _pool is None:
        _pool = AsyncConnectionPool(settings().database_url, min_size=1, max_size=10, open=False,
                                    kwargs={"row_factory": dict_row, "autocommit": False, "prepare_threshold": None})  # safe behind Neon's pooler
        await _pool.open()
    if _owner_pool is None:
        _owner_pool = AsyncConnectionPool(settings().owner_database_url, min_size=1, max_size=3, open=False,
                                          kwargs={"row_factory": dict_row, "autocommit": False, "prepare_threshold": None})  # safe behind Neon's pooler
        await _owner_pool.open()


async def close_pools() -> None:
    global _pool, _owner_pool
    for p in (_pool, _owner_pool):
        if p is not None:
            await p.close()
    _pool = _owner_pool = None


@asynccontextmanager
async def tenant(workspace_id: UUID | str | None, user_id: UUID | str | None = None) -> AsyncIterator[AsyncConnection]:
    """A transaction scoped to one workspace (and optionally a user)."""
    if _pool is None:
        await open_pools()
    assert _pool is not None
    async with _pool.connection() as conn:
        async with conn.transaction():
            await conn.execute("select set_config('app.workspace_id', %s, true), set_config('app.user_id', %s, true)",
                               (str(workspace_id or ""), str(user_id or "")))
            yield conn


@asynccontextmanager
async def owner() -> AsyncIterator[AsyncConnection]:
    """Owner connection (bypasses row-level security). Only for signup, workspace creation and cross-tenant jobs."""
    if _owner_pool is None:
        await open_pools()
    assert _owner_pool is not None
    async with _owner_pool.connection() as conn:
        async with conn.transaction():
            yield conn


async def fetch(conn: AsyncConnection, sql: str, params: Any = None) -> list[dict]:
    cur = await conn.execute(sql, params)
    return await cur.fetchall() if cur.description else []


async def fetch_one(conn: AsyncConnection, sql: str, params: Any = None) -> dict | None:
    cur = await conn.execute(sql, params)
    return await cur.fetchone() if cur.description else None


async def scalar(conn: AsyncConnection, sql: str, params: Any = None) -> Any:
    row = await fetch_one(conn, sql, params)
    return next(iter(row.values())) if row else None
