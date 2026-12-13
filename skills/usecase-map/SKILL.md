---
name: usecase-map
description: Use to build or refresh the "where the product wins, by industry and use case" section of a market map for any product - a fixed list of about 15-20 use cases, each placed on a 2-axis chart built from the two decisive requirements (e.g. latency budget x retention), coloured wins / contested / another system wins, and grouped into readiness lanes (pitch now, design partner, after each roadmap item, works alongside). The only input is the customer profile; the skill derives use cases, budgets and industries live.
---

# 04 · Use-case map

## Purpose
Turn the product's winning metrics, the problems it solves and real industry workloads into one fixed use-case list that every later skill reuses (target companies, pitch kits, write-ups). Show at a glance where the product wins today, where it is contested, and what waits for the roadmap.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): product, what it does well, what it can't do yet, roadmap items |

Nothing else is given. Everything below is found live (or read from earlier skills' outputs, which were themselves found live).

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Winning dimensions | The 2–4 winning metrics from benchmarks-competitors; pick the two most decisive as axes |
| Candidate workloads | Industry engineering blogs, conference talks, vendor case studies, the problems from developer-problems |
| Requirement per use case | Published budgets where they exist (standards, regulator timeouts, protocol specs, public SLOs); practitioner norms otherwise |
| Who wins today | Competitor zones from benchmarks-competitors (e.g. in-memory engines, incumbent-API estate, object-storage systems) |
| Missing features | Roadmap items in the profile and docs (e.g. incumbent-API gateway, tiered storage) |
| Industries and examples | Industry workloads from account research; example companies with public sources |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Cross three lists: workloads where the winning metric decides the outcome; problems the product solves; industry workloads. Merge to ~15–20 non-overlapping use cases with short keys.
2. [judgement] Per use case write: plain name, the job in one sentence, value on each axis (with the source of the budget), hot retention, "includes" sub-workloads, industries.
3. [judgement] Result: product wins / contested / another system wins. Mark use cases that usually need a missing feature (square marker).
4. [judgement] Readiness lane: pitch now · with a design partner · after roadmap item X (one lane per missing feature) · works alongside.
5. [script] Draw the 2-axis map (log axes), zones for each system family, dots coloured by result; hover tooltip per dot with budget, retention, lane and a link to its row.
6. [script] Build the list below the map grouped by lane (see usecase-solutions for the panel content).
7. [judgement] One note under the map: where the budgets come from (published sources named, the rest practitioner norms) and what happens to older data.
8. [script] Write `usecases.json`, rebuild, publish after approval, check the page.

## Final format (keep it intact)
Layout: eyebrow and two-line headline, then a dark chart band with two log axes, a rounded zone box per system family, coloured dots (squares for use cases that need a missing feature) with labels, and a legend row under it (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
04 · WHERE <PRODUCT> WINS, BY INDUSTRY AND USE CASE
<Headline: every use case has <axis 1> and <axis 2>. <Product> wins the <zone>.>
┌──────────────────────────────── dark band ──────────────────────────────────┐
│ y: <axis 2> (log)                ┌ Other family zone ┐   ┌ Object-store zone┐│
│  ┌ In-memory zone ┐  ┌ <PRODUCT> WINS · range ───────┐                       ││
│  │ ○ use case     │  │ ● use case   ● use case        │  □ needs missing API ││
│  └────────────────┘  └────────────────────────────────┘                       ││
│        ← must be faster · <AXIS 1> · can be slower →                          │
└──────────────────────────────────────────────────────────────────────────────┘
[<PRODUCT> WINS] [CONTESTED] [ANOTHER SYSTEM WINS]  ● greenfield-friendly · ■ needs <incumbent> API
How <product> solves these real-time use cases        ← lanes "now" + "design partner"
What <product> takes on next, as the roadmap ships     ← one lane per roadmap item + "works alongside"
<one note: sources for budgets; where older data goes>
```
- The same colours in the map, the legend and the list.
- Dots are hoverable/clickable; the tooltip links to the row.

## Rules (general, dated)
- The only input is the customer profile; derive use cases, budgets and industries live.
- Define winning points from benchmarks first, then place use cases on them; positioning is visual, not a table.
- One refined, non-repeating use-case list reused everywhere (map, list, target filters). Don't miss any.
- Explain each use case in place, in the list under the map; no "see above / what this is ↑" back-and-forth.
- Don't show target accounts for "not a fit" or roadmap lanes; only pitch-now and design-partner use cases get accounts.
- Keep colours identical between map and list.
- Positive section titles ("Where <product> wins in each industry and use case").
- Don't add a paragraph that explains how to read the map (dots, zones, squares).
- Budgets cite published sources where they exist; label the rest as practitioner norms.

## Approval gates
- ⛔ The use-case list, axes values and lanes, before drawing.
- ⛔ Publishing the map.

## Outputs
- `usecases.json` (key, name, job, axis values, result, lane, needs-feature, includes, industries)
- The published map section (map version)
- A run record in profile-<customer>/runs/04-usecase-map.md

## Next action
- Pitch-now and design-partner use cases → usecase-solutions (write-ups + code), target-companies (filters), one-slide-pitch.
- Roadmap lanes → revisit when each roadmap item ships.
