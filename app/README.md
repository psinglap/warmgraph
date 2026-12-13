# Warmgraph

One app for go-to-market: build a market map from a URL, find live signals on every platform in one inbox,
respond on the right channel, publish approved content, track accounts, and get Slack digests.
Customers on Claude can drive it from Claude through MCP.

```
warmgraph-app/
├── db/migrations/        Postgres schema: 11 schemas, ~100 tables, row-level security per workspace
├── backend/              Python: API (FastAPI), signal engine, publishing, digests, market map, worker, MCP server
│   ├── warmgraph/api/routes/   workspace · signals · accounts · content · extension · brand · network
│   ├── warmgraph/signals/      adapters (HN, Reddit, SO, GitHub, dev.to, YouTube, RSS) · matching · AI gate + drafts · engine
│   ├── warmgraph/content/      publisher (dev.to, Reddit, Hashnode) · stats sync · asset checks
│   ├── warmgraph/brand.py      brand context + company profile (read first by every drafting prompt)
│   ├── warmgraph/network.py    warm network: LinkedIn connections → people, alias matching, review, ranking
│   ├── warmgraph/connectors/   gmail · composio · notion_import (any Notion database, columns mapped by the user)
│   ├── warmgraph/llm/router.py model routing, BYOK keys, cost metering
│   ├── warmgraph/research.py   market map phases (Claude + web search) → tables → tags, watchlist, accounts
│   ├── warmgraph/digests.py    morning / live signals / live today
│   ├── warmgraph/worker.py     per-workspace scheduler (ops.schedules)
│   └── warmgraph/mcp_server.py MCP tools for Claude
├── web/                  Next.js app (Today, Signals, Accounts, Content, Market Map, Settings)
└── extension/            Chrome extension: X / LinkedIn keyword search in the user's own browser (read-only)
```

## Run locally

```bash
# 1. Postgres 17
brew install postgresql@17 && brew services start postgresql@17
createdb warmgraph

# 2. Backend
cd backend
uv sync
uv run python scripts/migrate.py                       # applies db/migrations
uv run uvicorn warmgraph.api.main:app --reload --port 8000             # API, docs at /docs
uv run python -m warmgraph.worker                      # scheduler (separate terminal)
uv run pytest                                          # tests

# 3. Web
cd ../web && npm install && npm run dev                # http://localhost:3000, dev sign-in by email

# 4. Extension (optional): chrome://extensions → Load unpacked → extension/
#    Pair it from Settings → Browser.
```

New workspaces start empty and customer-agnostic: sign in, enter your company website, then fill in
Settings → Company (profile) and Settings → Brand (names, voice, colours; "Suggest from website" drafts them).
Each teammate uploads their own LinkedIn `Connections.csv` in Settings → Import to get warm paths on Accounts.

AI runs on open-source models by default (gpt-oss-120b via Groq, then Cerebras, OpenRouter, or a local
Ollama): put `WG_GROQ_API_KEY` or `WG_CEREBRAS_API_KEY` in `backend/.env`. A workspace that adds an Anthropic
key in Settings → Connections switches to Claude at once, with open models as the backup. The market map uses
Claude's web search when a Claude key exists; otherwise it reads the company's own site plus Hacker News and
GitHub and labels anything else UNVERIFIED. Without any key, signals are still found on rules alone.

## Use with Claude (MCP)

Create an API key in Settings → API & MCP (scopes `read` + `draft`), then:

```bash
claude mcp add warmgraph -e WARMGRAPH_API_KEY=wg_... -- uv --directory /path/to/warmgraph-app/backend run python -m warmgraph.mcp_server
```

The `daily_signals_routine` prompt turns it into a daily scheduled task in Claude. Claude can read and draft;
anything public (sending email, scheduling, publishing) needs a click in Warmgraph unless the workspace turns
on auto-approve for that action (Settings → Approvals).

## Deploy (Railway + Neon)

1. **Neon:** create the database, then two roles:
   - the default owner role (e.g. `neondb_owner`), used for migrations, signup and the scheduler. It owns the
     tables, so it isn't limited by row-level security (no BYPASSRLS needed);
   - `warmgraph_app` (created by migration 0002; change its password right away), used by the API.

   Set `WG_OWNER_DATABASE_URL` and `WG_DATABASE_URL`.
2. **Railway:** one image (`backend/Dockerfile`, see `railway.json`) runs as three services with these start commands:
   - `api`: default `CMD`, which runs migrations and then the API;
   - `worker`: `uv run python -m warmgraph.worker`;
   - `mcp`: `uv run python -m warmgraph.mcp_server --http`.

   The fourth service, `web`, is the Next.js app.
3. Fill in `backend/.env.example` and `web/.env.example`. With `WG_ENV=prod` the API refuses to start on default secrets.

## How the pieces map to the old setup

| Before | In Warmgraph |
|---|---|
| Notion Signal tags + Live signals, 6:30 routine, laptop X/LinkedIn job | Signals inbox, tags manager, signal engine + worker, browser extension |
| Notion Channel Posts, Scheduled.so, Posting routine, `hub.py` | Content board, publisher, stats sync |
| 06:00 / 18:00 digest routines, Slack previews in Notion | `digests.py`, posted once per day to Slack |
| "📌 How Claude works with posts" | Settings → Playbook (posting + reply rules) |
| `GTM-Phases.md` market map sessions | Market Map (`research.py`) + new Phase 12 distribution |
| Luma outreach (warmgraph v0) | `events.py` + extension: Luma feeds → guest lists → ICP judge → "Add to accounts" → composer, Gmail send/sync, suppression rules. **Not carried over:** automatic event registration (form auto-fill) and Apollo email enrichment. |
