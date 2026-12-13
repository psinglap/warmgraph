---
name: one-slide-pitch
description: Use to make the one-page A4 pitch for one target account - the narrow use case the account's own sources support, a timeline visual of one real entity moving through events, "what you shared / where it fits / next / underneath", and a CTA to that account's trial-kit page. The only input is the customer profile; the per-run trigger is the account name (a row from target-companies). Everything else is found live.
---

# 11 · One slide pitch

## Purpose
Give sales something to send in a first message: one A4 slide, written for one account, that names the use case, the account and the product in the headline, shows the use case as a concrete timeline, and sends the reader to a kit they can run in 15 minutes. Built together with trial-kit (12); the slide's CTA opens the kit page.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, category, what it does well, naming, voice, standard lines |
| `account` (per-run trigger) | One account name from target-companies (07). The skill reads that account's row (stack, leader, signals, use-case keys) |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| The account's own engineering sources | Every signal URL in the account's row, read in full; then its engineering blog, talks, cloud/vendor case studies, job posts, repos |
| Recent news that changes the pitch | Last 6 months: layoffs, bankruptcy, acquisitions, outages, leader changes, platform launches |
| The one narrow lane | The narrowest workload the account has published evidence of, that the product fits today, and that runs beside their current stack |
| "What you shared" fact and quote | From the account's own source, with source name and date |
| Proof stats | Only numbers in the customer's claims register; untraceable numbers are marked |
| Kit URL and kit numbers | From trial-kit (12) for the same account |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Load the account row from target-companies; generate the per-account brief from it.
2. [judgement] Read every source in full; write `RESEARCH.md`: sources (URL + what it says), workload, pain, chosen lane and why, rejected lanes, named engineers, what could not be verified.
3. [judgement] Pick one lane: published by the account, fits the product today, beside their stack (no migration), with a business metric they care about. If a source contradicts the obvious pitch, follow the source. If the account is a poor fit, say so and still pick the most defensible lane.
4. [judgement] Write the copy: headline by formula, subtitle (concrete outcome + why it is low-risk), right-hand caption, the four rows, CTA text, legal footer.
5. [judgement] Draw a company-specific SVG timeline: one entity (one SKU, one rider, one order) moving through real event names with illustrative timestamps, the product lane against the account's slower path.
6. [script] Fill `account.json` (slug, name, kit_name, pdf, tagline, use, alt = full slide text, mapname).
7. [script] Render `slide.html` to an A4 PDF (must be exactly 1 page), a JPG and a review PNG; the CTA href is the kit URL.
8. [judgement] Look at the review PNG: headline at most 2 lines, nothing overlaps, text fits, timeline legible. Fix and re-render until clean.
9. [script] Leak scan: other company names, private-repo wording, wrong hosting line, customer/partner claims without a source, numbers that don't match the kit's CI.
10. [script] Make the slide-view page (slide image + PDF download + kit link); bundle slide view and kit page into the report; add the account's entry to the report's kit registry (`use`, `slide`, `kit`, `repo`).
11. [script] Copy the PDF into the account's repo folder; log the account in the status file.

## Final format (keep it intact)
Layout: one A4 page with a dark top band (logo, "Prepared for" tag, headline, subtitle, caption, timeline visual), a light stats row, a two-column lower half (four labelled rows on the left, the kit CTA on the right) and a small legal footer (see the sketch below). Worked example: write your own in `examples/<customer>.md` (not included).

```
┌──────────────────────────────── A4, one page ─────────────────────────────────┐
│ DARK BAND                                                                       │
│ <product logo>                                    Prepared for [<Account>]     │
│ <Use case> for <Account>, on <Product>.          (headline, max 2 lines)       │
│ <Subtitle: concrete outcome, bold where it       │ <Caption, right:            │
│  matters; "It runs beside <their stack>, so      │  "One <entity> at one <x>,  │
│  nothing else has to move.">                     │   as the event log sees it."│
│ TIMELINE VISUAL                                                                 │
│  <product lane>  ─o──o──●── <event> at <t> · +<n> ms ───────────────            │
│  <their path>    ▬▬▬▬▬▬▬░░░░░ still shows <old state> · <n> s ░░░ ▭           │
│  time axis + 3–4 event log lines (real event names, illustrative values)       │
│                                                 From the creators of <OSS logo>│
├─────────────────────────────────────────────────────────────────────────────────┤
│ STATS ROW  <N×> <label>   <N×> <label>   <N–M%> <label>                         │
│ footnote: what was compared, who tested, "Results vary by workload."           │
├──────────────────────────────────────┬──────────────────────────────────────────┤
│ What you shared │ their fact (source)│ Try it in 15 minutes. Let the numbers    │
│ Where it fits   │ the lane, keys,    │ decide.                                  │
│                 │ what stays         │ A ready-made kit for <Account>: <scale>…│
│ Next            │ the follow-on      │ [ Open the <Account> kit and write-up → ]│
│ Underneath      │ <product, powered  │ Then a 2–4 week evaluation on one        │
│                 │ by OSS>            │ mirrored <topic>. No advantage, no       │
│                 │                    │ migration.   <contact> · <domain>        │
├──────────────────────────────────────┴──────────────────────────────────────────┤
│ legal footer: trademarks, "<Account> name identifies the intended reader only;  │
│ no affiliation is implied", source of architecture facts, "illustrative"        │
└─────────────────────────────────────────────────────────────────────────────────┘
```
- Files per account: `account.json`, `RESEARCH.md`, `slide.html`, `<Brand>_<Account>_<UseCase>.pdf`, `slide.jpg`, `slide-view.html`.
- Headline test: a reader of only the headline knows the vendor, the use case and that it is for them.

## Rules (general, dated)
- Headline = use case + account + product, plain words ("Real-time <use case> for <Account>, on <Product>."). Never a clever tagline or contrast line.
- The subtitle carries the concrete outcome and why it is low-risk (runs beside their stack).
- Write as an experienced GTM operator and product marketer: clear, concise, easy to understand.
- One very specific use case per account, from that account's own published details; never a generic category pitch.
- Build accounts one at a time to the quality of the first reviewed one (the gold reference); at most 3 in parallel, each fully personalized; never reuse another account's names or text.
- Attribute every account fact to its source; never present a company as a customer, partner or user without a public source.
- Stats come only from the claims register; mark any that cannot be traced.
- Say what the product lacks today when it matters for the lane.
- Never say a repo is private on the slide or kit page.
- Every link opens in a new tab with an absolute URL; every page is bundled behind the one shareable report link.
- Check the latest news before pitching; flag a bankrupt, acquired or leaderless account as a weak near-term target.
- Hosting and other easy-to-get-wrong facts use the profile's standard line word for word.

## Approval gates
- ⛔ The first (gold reference) account: the customer reviews the slide before any other account is built.
- ⛔ Publishing slide pages and adding them to the report (the customer may pre-approve publishing each finished account; record that in the run record).
- ⛔ Sending the slide to anyone at the account: a person sends it.

## Outputs
- Per account: `RESEARCH.md`, `account.json`, `slide.html`, the PDF, `slide.jpg`, `slide-view.html`
- A kit-registry entry in the report (`use`, `slide`, `kit`, `repo`) so the account's row shows the links
- A status-file line per account; a run record in profile-<customer>/runs/11-one-slide-pitch.md

## Next action
- Same account → trial-kit (12) must be green before the slide is published (the CTA points to it).
- Leader and stack facts found → update target-companies and active-people.
- A slide that is sent → relationships (10) and the CRM, after approval.
