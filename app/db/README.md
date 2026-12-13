# Warmgraph database

Neon Postgres 17+. One schema per product area:

| Schema | Holds |
|---|---|
| `core` | users, sign-in, workspaces (tenants), members, API/MCP keys, files, audit log |
| `company` | the customer's own profile, ICP, competitors, owned assets, brand, posting/reply playbook, claims |
| `research` | market map runs and outputs (sources, benchmarks, adoption, pains, use cases) and distribution channels |
| `crm` | accounts, people, warm network, Gmail threads, the account timeline (`activities`), do-not-contact |
| `signals` | signal tags (phrases, excludes, platforms), watchlist, daily runs, and every signal from every platform |
| `engage` | every reply or outreach message (`messages`) with the facts it cites; events and attendees |
| `content` | posts, media, reviews, versions, publish attempts; `post_gate` view |
| `analytics` | daily post/asset/site metrics, `platform_daily` view (engagement log), digests |
| `integrations` | connections (encrypted), Slack destinations, Gmail sync state, browser extension devices and tasks |
| `billing` | plans, price book, subscriptions, one-time licences, credit ledger |
| `ops` | job schedules and runs, model routes, model usage, data-provider calls |

## Rules

- Every tenant table has `workspace_id` and row-level security. The API sets the tenant per request with
  `select set_config('app.workspace_id', '<uuid>', true)` and connects as a non-superuser role.
  Signup, migrations and admin jobs use the owner role.
- Primary keys are time-ordered UUIDs (`core.uuid_v7()`).
- Lists people edit are rows, not comma-separated text (e.g. `signals.tag_phrases`).
- Daily numbers are rows by date; change since yesterday is computed (`analytics.platform_daily`).
- The go-live gate is computed (`content.post_gate`), never stored.

## Apply

```bash
psql "$DATABASE_URL" -f db/migrations/0001_init.sql
```

## Checked

`0001_init.sql` was applied to an embedded Postgres 17.4 (PGlite). It produced 95 tables, 1 partition and 2 views across 11 schemas, with 90 tables under row-level security. These were checked as a non-superuser role:

- tenant B can't see tenant A's rows;
- a cross-tenant insert is blocked;
- the same link saved twice is rejected, regardless of case or trailing slash;
- the gate view shows "⛔ waiting on …" until the linked asset is live;
- `platform_daily` computes day-over-day change (100 → 160 impressions = +60).
