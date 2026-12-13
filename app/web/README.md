# Warmgraph web

Next.js 16 (App Router) + Tailwind v4 + Auth.js v5. Talks to the FastAPI backend in `../backend`.

## Run

```sh
cp .env.example .env.local   # set AUTH_SECRET (openssl rand -base64 32); Google keys optional
npm install
npm run dev                  # http://localhost:3000, backend expected on http://localhost:8000
```

In development, sign in with "Continue with email (dev)", e.g. `demo@warmgraph.local` for the seeded workspace.
The Google button appears only when `AUTH_GOOGLE_ID` and `AUTH_GOOGLE_SECRET` are set.

## How it talks to the API

- Sign-in: the Auth.js `jwt` callback exchanges the identity at `POST /v1/auth/session` (with `X-Internal-Secret`)
  and keeps the backend token inside the encrypted session cookie. It is never put in the client session.
- Server components call `api()` in `lib/api.ts`, which adds `Authorization` and `X-Workspace-Id`.
- Client components call `wg()` in `lib/client.ts`, which hits `/api/wg/*`, a proxy route that adds the same headers.
- The current workspace lives in the `wg_ws` cookie (switch via `POST /api/workspace`).

## Layout

- `app/(app)/*` authenticated pages (Today, Signals, Accounts, Content, Market Map, Settings)
- `app/login`, `app/onboarding`
- `components/ui` primitives, `components/shell` rail, `components/<area>` page parts
- `lib/` api helpers, types, platform labels, formatting
