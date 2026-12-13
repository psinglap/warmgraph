"""Apply db/migrations/*.sql in order, once each (tracked in public.schema_migrations). Uses the owner URL."""

import asyncio
import os
from pathlib import Path

import psycopg
from psycopg import sql

from warmgraph.config import settings

DIRS = ([Path(os.environ["WG_MIGRATIONS_DIR"])] if os.environ.get("WG_MIGRATIONS_DIR") else []) + \
    [Path(__file__).resolve().parents[2] / "db" / "migrations", Path("/db/migrations")]


async def main() -> None:
    mdir = next(d for d in DIRS if d and d.is_dir())
    async with await psycopg.AsyncConnection.connect(settings().owner_database_url, autocommit=True) as conn:
        await conn.execute("create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz default now())")
        done = {r[0] for r in await (await conn.execute("select name from public.schema_migrations")).fetchall()}
        # Databases created before this runner existed already have the first migrations.
        if not done and (await (await conn.execute("select to_regclass('signals.signals')")).fetchone())[0]:
            for f in sorted(mdir.glob("*.sql")):
                exists = {"0001_init.sql": "signals.signals", "0002_generation_and_approvals.sql": "company.approval_policies",
                          "0004_platform_topics.sql": "signals.platform_topics"}.get(f.name)
                if f.name == "0005_shared_model_routes.sql":
                    pol = (await (await conn.execute("select 1 from pg_policies where policyname = 'read_defaults_and_own'")).fetchone())
                    exists = "ops.model_routes" if pol else None
                if f.name == "0003_reference_data.sql" or (exists and (await (await conn.execute("select to_regclass(%s)", (exists,))).fetchone())[0]):
                    await conn.execute("insert into public.schema_migrations (name) values (%s)", (f.name,))
                    done.add(f.name)
        for f in sorted(mdir.glob("*.sql")):
            if f.name in done:
                continue
            print("applying", f.name)
            async with conn.transaction():
                await conn.execute(f.read_text())
                await conn.execute("insert into public.schema_migrations (name) values (%s)", (f.name,))
        # Production: replace the dev password of the app role (set WG_APP_DB_PASSWORD).
        pw = os.environ.get("WG_APP_DB_PASSWORD")
        if pw:
            await conn.execute(sql.SQL("alter role warmgraph_app password {}").format(sql.Literal(pw)))
    print("migrations up to date")


if __name__ == "__main__":
    asyncio.run(main())
