---
name: target-companies
description: Use to build or refresh the "use cases and target companies" section of a market map for any product - a prioritised list of named accounts per use case, each with the stack it runs today and the source, its tech leader, the real-time workload or job it runs today, dated public signals, the people and issues at the account, the warm-network count and pitch-kit links. The only input is the customer profile; the skill finds industries, accounts, leaders and signals live from the internet.
---

# 07 · Target companies

## Purpose
Give the seller a list of named accounts to approach, filtered by use case, each with a factual reason to reach out now and the account's own words to pitch with. Feeds one-slide-pitch, trial-kit, relationships and public-signals.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, category, strengths, target regions, account filter (size/stage), voice |

Nothing else is given. Everything below is found live by the skill (or read from earlier skills' outputs).

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Industries | Where the "pitch now" use cases (usecase-map) concentrate, where competitors leave open lanes (benchmarks-competitors), where budgets exist; include industries the obvious list misses |
| Accounts | One research agent per region × industry slice: brand lists, funding/stage data, engineering blogs, case studies |
| Stack evidence | What each account runs today, with a source: engineering blog, vendor case study, job post, talk, GitHub org |
| Tech leader | CTO / VP Eng / platform head with a source, tagged V (source in last 18 months), P (older/probable), U (unconfirmed) |
| Workload today | The real-time job the account runs now, in its own words, and where the product fits beside it |
| Public signals | Job posts naming the incumbent or the problem, engineering blogs, talks, GitHub repos and issues, news (funding, outages, leadership), migrations off the incumbent, language affinity, direct mentions; each with URL and month |
| People signals | Issue authors at the account (developer-problems), community people (active-people) |
| Use-case keys | Mapped to usecase-map keys |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Pick industries and regions from the profile and earlier skills; size the target count per region × industry.
2. [judgement] Run parallel research agents per slice with one shared brief and field list (see data shape); budget 15–30 searches each.
3. [script] Merge, de-duplicate, fix names (parent brands, subsidiaries); fold any side list of accounts with signals into the main list.
4. [judgement] For each account: stack + source, leader + V/P/U, workload today, one-line factual pitch (the use case at this account), use-case keys.
5. [script] Signals pass: search each signal type per account; keep only those with a URL and a month, prefer the last 18 months.
6. [script] Join people signals: issue authors and their issues by problem, community people by relationship.
7. [script] Join the warm-network count per account from relationships (counts and top people per team member; never raw exports).
8. [judgement] Priority: P1 = strong fit + strong recent signal; P2 = good fit; P3 = longer shot. Raise accounts with people signals or warm connections.
9. [script] Add pitch-kit links per account as one-slide-pitch and trial-kit finish them.
10. [script] Write data, rebuild, check in a screenshot (filters, one expanded row), publish after approval.

## Final format (keep it intact)
Layout: eyebrow, headline and short intro, a row of use-case pills, a search box and dropdown filters, then one wide table with one row per account (the Network column sits to the right of Public signal); see the sketch below. Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
06 · USE CASES AND TARGET COMPANIES
Pick a use case, see who runs it, and pitch them in their own words.
<Regions> companies, plus …, each with a <workload> it runs today and a dated public signal: <signal types>.
Leader marks: [V] verified · [P] probable · [U] unconfirmed. "Network" shows the most relevant people in <team>'s connections.

USE CASE (All N)  PITCH NOW (● use case n) (● …)   DESIGN PARTNER (● …)
[Search company, person, stack]  [INDUSTRY ▾] [COUNTRY ▾] [PRIORITY ▾] [NETWORK ▾] [SIGNAL ▾]
N of N companies
┌──────────────┬──────────────┬──────────┬───┬────────────┬──────────┬────────────┬────────────┬─────────┐
│ COMPANY      │ PEOPLE &     │ USE      │PRI│ <CATEGORY> │ CTO /    │ REAL-TIME  │ PUBLIC     │ NETWORK │
│              │ GITHUB       │ CASES    │   │ STACK /    │ TECH     │ WORKLOAD   │ SIGNAL     │ (A / B) │
│              │              │          │   │ EVIDENCE   │ LEADER   │ TODAY      │            │         │
├──────────────┼──────────────┼──────────┼───┼────────────┼──────────┼────────────┼────────────┼─────────┤
│ Name         │ [N ON X]     │ uc, uc   │P1 │ stack with │ Name,    │ workload + │ [ENG BLOG] │ counts  │
│ Country·Ind. │ n engineers ·│          │   │ numbers    │ title [V]│ where the  │ text 2026-07↗│ + top │
│ ┌kit box───┐ │ n issues     │          │   │            │          │ product    │ [JOB POST] │ people  │
│ │lane line │ │ problem tags │          │   │            │          │ fits       │ …          │         │
│ │Slide ↗   │ │ Details ▸    │          │   │            │          │            │            │         │
│ │Kit ↗ GH ↗│ │              │          │   │            │          │            │            │         │
└──────────────┴──────────────┴──────────┴───┴────────────┴──────────┴────────────┴────────────┴─────────┘
Details ▸ opens: People to engage (person · relationship · what they did ↗ · next step), then issues by problem.
```
- Filter rows: use case pills first; then industry, country, priority, network, signal (signal includes people-signal options: engaging with the product, filing incumbent issues, known writer/speaker, alumni who can refer).
- Only "pitch now" and "design partner" use cases appear as pills.
- Leader V/P/U as coloured chips; signal type as a small coloured tag; every link opens in a new tab.

## Rules (general, dated)
- The only input is the customer profile; find industries, accounts, leaders and signals live.
- Prefer well-known brands, late stage (Series D+) or public, in the profile's regions.
- Look past the obvious industries (e.g. media, commerce, ad tech); flag industries where governance slows adoption instead of leading with them.
- Every account gets at least one searched signal relevant to the product or use case; one consolidated list, never a separate signals list.
- Filter order: industry, country, use case in row 1; network, signal, priority in row 2 (the use-case pills later moved above the dropdowns).
- Show account-level issues and engineer profiles in the account row: a short summary upfront, details on click. Don't clutter.
- Remove "how to use" lines ("Pick a use case to see who runs it…"). Show leader marks as coloured chips.
- Don't add highlight call-outs ("see 21 target accounts"); the filters do that.
- Pitch line states the account's own workload and a narrow side lane; never claim the account is a user or customer without a public source.
- Every fact has a source URL and a month; leaders tagged V/P/U by source age.

## Approval gates
- ⛔ Industry and region choice, and the priority cut (P1/P2/P3), before building kits.
- ⛔ Publishing the map.
- ⛔ Any outreach to an account: drafts only.

## Outputs
- `companies.json` (one row per account, see data shape) with signals, people, connections counts, kit links
- Research notes per region × industry slice, each with method and gaps at the top
- The published target section (map version)
- A run record in profile-<customer>/runs/07-target-companies.md

## Next action
- P1 then P2 accounts → one-slide-pitch and trial-kit, one at a time.
- Accounts + people → relationships (CRM, warm paths).
- Accounts → public-signals for ongoing watch.
