---
name: benchmarks-competitors
description: Use to build or refresh the "benchmarks and competitors" section of a market map for any product - the 2-4 decision metrics where the product wins as headline tiles, one board placing every vendor on the main metric with key attributes, and a competitor x industry concentration heatmap with geography. The only input is the customer profile; the skill finds competitors, decision metrics, published benchmarks and customer logos live.
---

# 03 · Benchmarks and competitors

## Purpose
Show, in one consumable visual, where the product wins against every alternative on the metric buyers decide on, where it trades off, and which industries each competitor already holds (so open lanes are visible). Feeds usecase-map (04), one-slide-pitch, why-it-matters and blogs.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): product, category, what it does well, its own benchmark sources |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Competitors in four groups | Incumbent, direct, cloud-native (hyperscaler), adjacent; from vendor sites, comparisons, landscapes, market events (acquisitions) |
| Decision metrics | Buyer sources first: RFP templates, analyst criteria, "how we chose X" posts, comparison pages, docs headings (e.g. p99 latency, throughput, footprint, cost; or accuracy, time to value, uptime) |
| Published results | Each vendor's benchmarks, independent tests, competitor-run comparisons, standard harnesses (e.g. OpenMessaging Benchmark); with hardware, payload and settings |
| Product's own results | The profile's benchmark posts and any team benchmark campaign, with versions and hardware |
| Attributes | Runtime, storage, compatibility with the incumbent's API, licence (or the category's equivalents) from docs |
| Concentration | Published customer logos and case studies per competitor, counted by industry and region |
| Regulated-industry needs | Vendor-risk, audit and data-residency rules per country |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From the profile, list competitors in the four groups; write one short battlecard each (strengths, weaknesses, recent moves, where the product wins and loses, landmines).
2. [judgement] Identify the category's decision metrics from buyer sources.
3. [script] Collect published results per vendor and metric; save with source, date, conditions and a label: [VENDOR] / [INDEP] / [COMPETITOR-RUN] / [UNVERIFIED].
4. [judgement] Normalize units; show unlike tests as ranges on a log scale, never as a race.
5. [judgement] Pick the 2–4 metrics where the product clearly wins → headline tiles (multiplier + the two raw values + condition).
6. [judgement] Trace every tile number to a published source; drop or mark any that can't be traced; check the product's own materials agree with each other.
7. [script] Count published logos per competitor × industry → H/M/L, plus a geography column.
8. [judgement] Name the open lanes (industries where the winning metric matters and competitors are thin) → usecase-map.
9. [script] Write the data into the map, rebuild, publish after approval, check the page.
10. When a same-hardware team benchmark exists, compare the product's results with it before any public claim; record which numbers come from which run.

## Final format (keep it intact)
Layout: section header and one-sentence headline, a row of 2–4 big number tiles, one board with a range bar per vendor on a log axis plus attribute pills, then a vendor × industry dot heatmap with a geography column (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
03 · BENCHMARKS AND COMPETITORS
<Headline: the product's clearest published win, one plain sentence>

<N×>               <N×>                <N×>                <±N%>
<metric vs incumb> <metric vs incumb>  <metric>            <cost or footprint>
<a vs b, condition><a vs b, condition> <a vs b>            <source type, e.g. self-reported>

┌─────────────────────────────────────────────────────────────────────────────┐
│            <WINNING ZONE · UNDER X>   <SLOW ZONE>  RUNTIME STORAGE API LICENCE│
│ ▓ <Product>        ●  <lo–hi>                   [pill] [pill] [pill] [pill]│ ← highlighted row
│ Vendor A      ●───  <lo–hi>                     [pill] [pill] [pill] [pill]│
│ …one row per vendor, range bar on a log axis; "no comparable p99 published"│
│ PUBLISHED <METRIC> · LOG SCALE · LEFT IS FASTER   ● strength ● trade-off ● gap│
└─────────────────────────────────────────────────────────────────────────────┘
Sources are vendor benchmarks and docs: <list>. Each vendor tests on its own hardware.

Where competitors are concentrated
VENDOR | <industry 1> … <industry 9> | GEOGRAPHY        dot size = H / M / L / ·
```
- One combined visual for all vendors; attribute pills coloured strength / trade-off / gap.
- The product row stays even where it loses (e.g. API compatibility "In progress").

## Rules (general, dated)
- The only input is the customer profile; find competitors, metrics and results live.
- Show competition in one visual built on the winning points (e.g. latency), not many tables.
- Combine benchmarks and competitors in one section, easy to consume for all vendors.
- Don't add explanatory paragraphs above or inside the chart (how to read it, what the bars mean); one source note under it.
- Don't add a legend line explaining dot size in the heatmap; keep spacing tight.
- Label every result by who ran it; never present unlike tests as a like-for-like race.
- Every public number must be traceable; mark untraceable vendor claims and keep them out of tiles.
- Keep losing rows and say what the product can't do yet.
- Count only published logos and case studies for concentration; don't estimate totals.
- Compare against real published numbers, never default config limits. Label each comparison with its source and say when hardware differs.
- Keep separate test runs separate; never blend a use-case test with a team benchmark, and never attribute a team benchmark to a person.

## Approval gates
- ⛔ Headline tiles and their sources, before building the board.
- ⛔ Publishing the map.
- ⛔ Any public comparison claim (blog, post, brief) based on new benchmark runs.

## Outputs
- `notes/competitors.md` (battlecards), `notes/benchmarks.md`, `benchmarks.json`, `heatmap.json`, claims register entries
- The published section (map version)
- A run record in profile-<customer>/runs/03-benchmarks-competitors.md

## Next action
- Winning metrics → axes of usecase-map.
- Open lanes → target-companies.
- Comparison numbers → why-it-matters, blog-writer, one-slide-pitch.
