---
name: public-signals
description: Use to give every target account a dated, sourced reason to reach out now (job posts, engineering blogs, talks, GitHub, news, migrations off the incumbent) and to run the daily competitor watch. Fills the "Public signal" column and Signal filter of the target-companies section and the competitor block of the daily signals digest. The only input is the customer profile; accounts, competitors, feeds and handles are found live.
---

# 08 · Public signals

## Purpose
Answer "why this account, why now" with public evidence a seller can open, and tell the team each day what competitors shipped or claimed. Feeds target-companies (07) priority, one-slide pitches (11), trial kits (12) and the daily signals digest shared with problem-signals (09).

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, category, strengths, regions, voice |

Nothing else is given. The account list comes from target-companies (07); everything below is found live.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Signal types for this category | From the profile: incumbent, problems (02), use cases (04), the product's tech (e.g. its language) and open-source project |
| Account signals | Per account: careers pages and job boards, engineering blogs, conference talk listings, GitHub org repos and issues its engineers filed (02/06), news, migration write-ups |
| Competitors to watch | From benchmarks-competitors (03): the 4–6 closest vendors, plus the customer's own accounts |
| Competitor handles and feeds | Their X and LinkedIn company pages and blog RSS/Atom feeds (test each; record the ones that 404) |

Sources: web search, careers pages and job boards, engineering blogs, conference sites and YouTube, GitHub API, news search, vendor blog feeds, and a scraping provider for X/LinkedIn company pages (e.g. Bright Data; such scrapers usually take profile or company URLs only, no keyword search). Record which sources blocked access.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
**A. Account signals (on build, then quarterly)**
1. [judgement] From the profile, set the signal types. Default set: job post naming the incumbent or problem · engineering blog on the stack or pain · conference talk · GitHub (org repos, engineers filing incumbent issues) · news (funding, launch, outage, leadership change) · migration off or evaluation of the incumbent · technology affinity (e.g. the product's language) · direct mention of the product or its OSS project.
2. [script] Per account, search each type; save raw results with the pull date.
3. [judgement] Read each hit; keep only signals with a URL and a month, preferably from the last 18 months. Write one factual line using the account's own numbers, systems and dates.
4. [script] Merge signals into the account record (never a separate list); add the type filter to the section.
5. [judgement] Re-score priority: P1 needs strong fit plus a strong recent signal; raise accounts with people signals (02/06 authors, contributors) or warm connections (10).

**B. Competitor watch (daily, inside the signals run)**
6. [script] Pull the last ~26 h of posts from the competitor watchlist (a few recent posts per X and LinkedIn company page via the scraping provider) and their blog feeds, one URL per call.
7. [judgement] Pick up to 4 items worth knowing: launches, pricing, benchmarks and customer stories over event promotion. Add one honest "So what for us" line.
8. [script] Write the competitor block into the daily digest (template in problem-signals). Never create engagement suggestions for competitor posts.

## Final format (keep it intact)
Layout: the Public signal column of the section 06 table (one coloured type chip, one factual line and a dated link per signal), and a competitor-watch block in the daily digest (one summary line, up to 4 linked bullets, one "So what for us" line); see the sketch below. Data shapes: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
06 · <USE CASES AND TARGET COMPANIES>
… each with a real-time workload it runs today and a dated public signal: an engineering
blog, a conference talk, a job post, a GitHub repo, or a move off <incumbent>.
Filters row 2: Network · Signal ▾ (Public signal: any / moved off <incumbent> / eng blog /
               talk / job post / GitHub / <tech> / news / no signal yet · People: …) · Priority
┌ Company ┬ … ┬ PUBLIC SIGNAL ───────────────────────────────────────────┐
│ <Name>  │   │ [ENG BLOG] <one factual line in their words>  2026-08 ↗  │
│         │   │ [JOB POST] <line>  2026-07 ↗                             │
│         │   │ (one chip per type; link opens the source in a new tab;  │
│         │   │  "None found yet" when empty)                            │
└─────────┴───┴───────────────────────────────────────────────────────────┘

👀 Competitor watch: <one line summing up the day>
 • <Company> · <short topic ↗> (<X | LinkedIn | blog>, <D Mon>) · <what it says> · <likes, comments>
 So what for us: <one honest line>            (or "Competitor watch: nothing new.")
```

## Rules (general, dated)
- The only input is the customer profile; signal types, competitors, handles and feeds are found live.
- Every signal has a source URL and a month; no URL, no signal. Never invent a signal or quote.
- Look for a relevant signal on every account (GitHub, Reddit, the product's language, its OSS project, anyone naming the pain); show "None found yet" honestly when there is none.
- Signals live inside the account row; fold any separate signals list back into the matching companies.
- Filter order: industry, country, use case on row 1; network, signal, priority on row 2.
- Don't tell the reader how to use the filters in the section copy.
- Competitor watch: one summary line, then at most 4 items, each with its link, and one "So what for us" line.
- Competitor posts are information, never engagement suggestions.
- Use free or capped scraper calls only; never call a provider tool that can bill per record without approval.
- Refresh account signals and leaders quarterly; competitor watch runs daily. (GTM-Phases, Phase 18)

## Approval gates
- ⛔ Signal types and the competitor watchlist, before the first run.
- ⛔ Any paid scraper or credit use.
- ⛔ Publishing the map; the first post of the digest to a shared channel.

## Outputs
- `signals[type, text, url, month]` inside each account in `companies.json`; method notes listing sources and which blocked
- The Public signal column and Signal filter in section 06 (map version)
- The daily competitor block in the signals digest
- A run record in profile-<customer>/runs/08-public-signals.md

## Next action
- P1 accounts with fresh signals → one-slide-pitch (11), trial-kit (12), relationships (10).
- Competitor claims worth answering → benchmarks-competitors (03), why-it-matters (15), posts.
- Daily digest assembly → problem-signals (09).
