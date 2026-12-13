---
name: usecase-solutions
description: Use to build or refresh the "How <product> solves these use cases" panel of a market map for any product - one expandable row per pitch-now and design-partner use case with its budget, retention and job, and inside it the product's proof (a tech-writer style write-up and a runnable showcase repo) plus a jump to target accounts; roadmap lanes go under "What <product> takes on next, as the roadmap ships". The only input is the customer profile; the use-case list comes from usecase-map.
---

# 05 · Use-case solutions

## Purpose
For every use case the product can take on now, give engineers and CTOs proof they can open and run: one write-up that reads like a good engineering blog and one small repo that starts with one command. Keep the panel clean: details and links sit inside each row. Feeds one-slide-pitch, trial-kit, blog-writer, why-it-matters and posts.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): product, naming, hosting line, voice |

Nothing else is given. The use-case list and lanes come from usecase-map; budgets, competitors and benchmarks are found live.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Use cases and lanes | `usecases.json` from usecase-map (pitch now, design partner, roadmap lanes) |
| Workload facts per use case | Engineering blogs, talks, standards and public SLOs (examples from each target region) |
| Incumbent baseline | A fair, tuned incumbent config and a standard harness (e.g. OpenMessaging Benchmark) |
| Product APIs and SDKs | Product docs and repos, to write the design and build sections correctly |
| Accounts per use case | target-companies, for the "See N target accounts" jump |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Pick one use case at a time (pitch-now first). Finish it fully before the next; don't spread thin.
2. [judgement] Write the write-up as a technical writer, fixed order: problem · budget · tail behaviour (why the peak, not the average, decides) · design with the product · build · test · benchmark against the incumbent, tuned fairly · where it fits in your workloads · running it in production · frequently asked questions · try it.
3. [judgement] Title and subtitle name the product and the use case in plain words; read it as a PMM and as an engineer, and answer the questions an engineer would ask.
4. [script] Build the showcase repo: one-command start (docker compose), a realistic simulator, role scripts, a bridge from the incumbent so it can run alongside, benchmark parameters, comparison script, example results CSV and graphs.
5. [script] Put all repos in one public repo, one folder per use case; link each row's "Code" to its folder.
6. [script] Bundle each write-up into the map (one share link) and add the row chips; every link opens in a new tab.
7. [judgement] For roadmap lanes, keep the row (budget, retention, what it is, includes, industries) without proof or accounts.
8. [script] Publish after approval; open every link on the published page.

## Final format (keep it intact)
Layout: a panel per lane with a title line, a table of use-case rows (name, budget, retention, what it is, a small proof chip, an expand toggle); one expanded row shows includes/industries tags, a proof box with write-up and code links, and a jump to target accounts (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
How <product> solves these real-time use cases
┌ Pitch now  <one line why it fits today> ─────────────────────────────────────┐
│ USE CASE          LATENCY BUDGET   HOT RETENTION   WHAT IT IS                 │
│ ● Use case name   <budget>         <retention>     First sentence.         + │
│                                                    [WRITE-UP + CODE ▾]       │
│ ▸ expanded: rest of the description · INCLUDES tags · INDUSTRIES tags         │
│             ┌ <Product> proof ──────────────────────┐                         │
│             │ [WRITE-UP] <write-up title ↗>          │                         │
│             │ [CODE]     Runnable demo on GitHub ↗   │                         │
│             └────────────────────────────────────────┘                        │
│             See N target accounts ↓                                          │
└──────────────────────────────────────────────────────────────────────────────┘
┌ With a design partner  <what a buyer wants first> ── same rows ──────────────┐
What <product> takes on next, as the roadmap ships
┌ With <roadmap item>  <what moves over> ── rows without proof or accounts ─────┐
```
Write-up section order (fixed): problem · budget · tail behaviour · design · build · test · benchmark · fit · production · FAQ · try it.

## Rules (general, dated)
- The only input is the customer profile; the list comes from usecase-map, everything else is found live.
- Show write-ups and code inside the rows via clickable links; don't put them upfront or clutter the panel.
- One flowing write-up per use case, like a tech writer's engineering blog (why, budget, design, test), not a list of steps; not separate blog, benchmark and repo pages.
- One use case at a time, done properly, then the next.
- Every repo: simplified, reusable, pluggable immediately, with a benchmark plan, graphs and a real-time test.
- Name the product in the title and subtitle; use plain titles (no internal jargon terms).
- Section names: "Where it fits in your workloads", "Frequently Asked Questions".
- Use examples from every target region, not one country.
- Panel title is positive: "How <product> solves these real-time use cases", not "What <product> can take on today".
- Highlight that a write-up and code exist on each row (a small chip), since readers missed them.
- All code in one public repo, folder per use case, each linked directly from its row; links open in a new tab.
- Everything the map links is bundled into the map so one share covers it.
- Roadmap lanes get no proof and no target accounts.

## Approval gates
- ⛔ The first write-up and repo, before replicating the format to other use cases.
- ⛔ Pushing repos or making them public.
- ⛔ Publishing the map.

## Outputs
- N write-up pages (bundled in the map), N repo folders in one public repo
- KITS / code-link data per use case, the published panel (map version)
- A run record in profile-<customer>/runs/05-usecase-solutions.md

## Next action
- Write-ups and repos → one-slide-pitch and trial-kit per account (narrowed to one account's workload).
- Tested use cases → why-it-matters, blog-writer, github-usecase, post-*.
