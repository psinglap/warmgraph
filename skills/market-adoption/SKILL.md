---
name: market-adoption
description: Use to build or refresh the "usage and adoption" section of a market map for any product - market anchors (installed base, spend intent), GitHub size vs momentum, monthly package downloads, the product's own growth line, and where users gather (channels by audience size). The only input is the customer profile; the skill finds competitors, repos, packages, channels and numbers live from the internet.
---

# 01 · Market adoption

## Purpose
Open the market map on a positive note: the category is already core spend, the incumbent's installed base is the product's market, and the product is the fastest-moving option. Also show where the category's users gather, so distribution and posts know where to go. Feeds benchmarks-competitors (03), active-people, public-signals and every post-* skill.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, category, open-source project, regions, voice |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Incumbent and competitors | From the profile's category: vendor sites, "X vs Y" searches, landscapes (e.g. CNCF) |
| Market anchors | Incumbent's site claims, public filings (10-K customer counts, $100K+ customers), acquisition releases, vendor surveys with sample sizes and regional splits |
| Repos and stars | GitHub API for each competitor's main repo; 12-month star growth from OSSInsight star history |
| Packages and downloads | The client packages per ecosystem (PyPI, npm, crates.io, Maven, Docker Hub, NuGet, Go proxy), last-30-day downloads; release dates to flag unmaintained ones |
| Own growth line | Stars over time, registry download totals, community members, unique issue/PR authors per 6 months, foundation milestones (e.g. graduation) from board reports |
| Channels | Subreddits, Slack/Discord servers, forums, conferences, launch threads, with audience size and who holds each (neutral / incumbent / competitor / own) |
| SaaS fallback | Review counts (G2, Capterra, TrustRadius), web traffic, app ranks, job posts mentioning the tool |

Sources: GitHub REST API, OSSInsight, pypistats, npm downloads API, crates.io API, Docker Hub v2, Maven Central, SEC EDGAR, vendor and survey pages, Reddit about pages, Slack/Discord invite pages, event sites. Record which sources blocked access.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From the profile, name the incumbent, 5–7 competitors and the product's own open-source project.
2. [script] Pull stars, forks, contributors for each repo; star history for 12-month growth. Save raw JSON with the pull date (project folder, never /tmp).
3. [script] Pull last-30-day downloads for the main client packages of the incumbent, competitors and the product; note last release date.
4. [judgement] Pick 4 market anchors from primary sources (site claim, filing, acquisition release, survey). Each gets a source line for its "i" popover.
5. [script] Build the product's growth series (stars, downloads, community, authors) at 3–5 dated points.
6. [script] Pull channel audience sizes; tag each holder and type (forum, chat, conference).
7. [judgement] Write the headline: positive, the product as the fastest-growing option in a growing category. Never "the incumbent is everywhere".
8. [judgement] Write one tooltip per metric a non-engineer may not know (e.g. what registry downloads mean and why they matter more than stars).
9. [script] Write the data into the map, rebuild, publish after approval, check the published page.

## Final format (keep it intact)
Layout: eyebrow, positive headline and two-sentence intro, a row of four big anchor numbers with info icons, two side-by-side charts (GitHub size vs momentum scatter, monthly downloads bars), a full-width growth line, then a full-width channels bar chart (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
01 · USAGE AND ADOPTION
<Positive headline: category is core infrastructure, and <project> is its fastest-growing engine>
<Two-sentence intro: everyone budgets for it; the installed base is <product>'s market.>

<BIG 1> ⓘ      <BIG 2> ⓘ      <BIG 3> ⓘ      <BIG 4> ⓘ        ← 4 market anchors, source on click
┌ Size vs momentum on GitHub ⓘ ───┐ ┌ Monthly client downloads (log) ⓘ ─┐
│ x = stars (log), y = 12-mo growth│ │ horizontal bars, log scale         │
│ product dot highlighted, labelled│ │ product bar highlighted; an        │
│ "<name> · +N%"                   │ │ unmaintained package in red        │
└──────────────────────────────────┘ └────────────────────────────────────┘
┌ <Project>'s growth ⓘ ─────────────────────────────────────────────────────┐
│ star line with dated points + milestone (e.g. "<month year> · <milestone>")           │
│ inline facts: Community ~a → ~b · registry downloads ⓘ a → b → c · authors│
└────────────────────────────────────────────────────────────────────────────┘
┌ Where engineers gather: channels by audience size ────────────────────────┐
│ name / type  ▬▬▬▬ size   colour = neutral · incumbent-owned ·              │
│                          competitor-owned · own                           │
└────────────────────────────────────────────────────────────────────────────┘
```
- Highlight colour for the product only; others grey. Log scales where values span orders of magnitude.
- Sources sit in "i" popovers next to each number or chart title, never as footnotes.

## Rules (general, dated)
- The only input is the customer profile; find competitors, packages, channels and numbers live.
- Headline is positive. Don't demotivate with "the incumbent is everywhere"; frame its installed base as the product's market.
- Every big number has an "i" icon that shows its source on click.
- Explain unfamiliar metrics in a hover tooltip (what a registry download is and why it matters).
- Don't add a summary line that repeats what the chart shows (e.g. "X grew stars 30%, the fastest of any project").
- Every number has a source and pull date; label vendor claims and third-party estimates; write "not found" rather than estimate.
- Use the GitHub API for absolute stars; OSSInsight only for the growth trend (it undercounts).
- Never claim a channel, membership or partner without a public source.
- Keep the layout above; don't add tables that repeat the charts.

## Approval gates
- ⛔ Headline and the four anchors, before building charts.
- ⛔ Publishing the map.

## Outputs
- `raw/adoption/*.json` (stars, star history, downloads, channels), `adoption.json`, `notes/adoption.md` with sources and gaps
- The published adoption section (map version)
- A run record in profile-<customer>/runs/01-market-adoption.md

## Next action
- Channels → post-* skills (where to post, rules) and public-signals (sources to watch).
- Issue/PR authors and package users → active-people and target-companies.
- Competitor list → benchmarks-competitors.
