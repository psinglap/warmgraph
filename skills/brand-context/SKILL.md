---
name: brand-context
description: Use before any skill that writes or designs something people will see (blog, doc, slide, brief, post, image, market-map page). Builds and keeps profile-<customer>/brand.md - names, narrative, voice, words to avoid, logos, colours, fonts and the brand documents the owner has shared - and is read first by every writing and design skill. The only input is the customer profile plus any brand files the owner shares.
---

# 00b · Brand context

## Purpose
One place for how the customer looks and sounds, so every output uses the same names, story, voice, colours and logos without asking again. Built once, then updated each time the owner shares a brand file or corrects wording or design.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md) |
| shared files (optional) | Brand guide, logo files, one-pagers, decks, rules pages the owner shares. Stored as given; never redrawn |

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Product and part names, tagline, positioning lines | Homepage, product pages, docs, recent launch posts |
| Narrative | The story the company tells: the problem, who has it, why now, what's different. From homepage, about page, founder talks/posts |
| Colours and fonts | Sampled from the logo files and the live website CSS |
| Proof points it may claim | Own benchmarks, case studies, docs (with links) |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Collect the shared brand files into `profile-<customer>/brand/` (or note where they live); fetch the website pages and CSS.
2. [script] Sample colours from the logo files and site CSS; list fonts.
3. [judgement] Write the naming table: what to call the product and its parts, what never to say.
4. [judgement] Write the narrative in 4–6 plain lines (problem → who → why now → how the product answers → proof).
5. [judgement] Write voice and words to avoid, with a good and a bad example each.
6. [judgement] Write design rules: logo use, colour roles (primary, accent, failure/status), light and dark, fonts, image style.
7. ⛔ Show brand.md to the owner, then save it.
8. Each correction the owner makes to wording or design that is about the brand → add it here, dated, and say so in one line.

## Final format
Template: `format/brand-template.md`. Worked example: write your own in `examples/<customer>.md` (not included).
Sections, in order: Sources · Names · Narrative · Voice · Words and claims to avoid · Logos · Colours · Fonts · Images and charts · Changes (dated).

## Rules (general, dated)
- Use only the owner's logo files; never redraw, recolour or approximate a logo.
- Every colour has a role (primary, accent, failure/status, neutral) and a light and a dark value.
- Never name a competitor in any output unless the owner asks; don't demean anyone.
- No hype words or unprovable industry claims; each claim needs a source.
- Say the product name, not "we", in titles and subtitles.
- brand.md holds only current rules; drop superseded ones, keep a dated line under Changes.

## Approval gates
- ⛔ brand.md before other skills use it, and after any change to names or narrative.

## Outputs
- `profile-<customer>/brand.md` (+ `brand/` with the shared files or a pointer to where they live)

## Next action
Every writing and design skill (blog-writer, why-it-matters, one-slide-pitch, trial-kit, post-*) reads brand.md before drafting.
