---
name: customer-profile
description: Use first for any new customer - turns a company URL into profile-<customer>/profile.md, the single input every other GTM skill reads. Also use to refresh the profile when the product ships something new.
---

# 00 · Customer profile

## Purpose
One short, current profile of the seller so every other skill can find signals and take action without asking again.

## Input
| Input | What it is |
|---|---|
| `url` | The company's website |
| optional | target regions, sample pitch to match, known customers |

## What the skill finds on its own (live)
Homepage, product, pricing, about, docs, blog, careers, customers and changelog pages; the open-source repo if any; press and funding.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Fetch the company pages and repo; save raw copies with the date.
2. [judgement] Classify the product type (developer infra / OSS, B2B SaaS, data or AI platform, fintech or regulated, hardware or IoT, consumer). This picks the source packs other skills use.
3. [judgement] Name the category in one line.
4. [judgement] Write the product parts and the brand names to use in copy.
5. [judgement] Write what it does well today, with a source for each.
6. [judgement] Write the standard lines (facts easy to get wrong, e.g. hosting), used word for word everywhere.
7. [judgement] List own benchmarks, own repos, target regions and voice.
8. ⛔ Show the profile for approval, then save it.

## Final format
Template: `format/profile-template.md`. Worked example: write your own in `examples/<customer>.md` (not included). `profile.md`: one table, fields: Company URL · Product · Relationship to open source · Category · Product type · What it does well · Standard lines · Own benchmarks · Own repos · Target regions · Voice. Brand and publishing details live in `brand.md` and `publishing-routes.md` beside it.

## Rules (general, dated)
- Every fact has a source; write "not found" instead of guessing.
- Only current facts. Drop anything the customer says no longer applies, rather than keeping it as "not yet".

## Approval gates
- ⛔ The profile, before any other skill uses it.

## Outputs
`profile-<customer>/profile.md`, raw page copies.

## Next action
All other skills (01–22) start from this profile.
