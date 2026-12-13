---
name: post-devto
description: Use to prepare a dev.to cross-post of a published company blog (front matter, canonical URL, tags, series, cover image) for any company. The only input is the customer profile, plus the blog the cross-post is from; the skill finds tags, series, facts and links live. Saved as an unpublished draft; a person approves before it goes live.
---

# 21 · Post: dev.to

## Purpose
Put a hands-on version of a published blog in front of dev.to readers without splitting search credit: canonical URL back to the company blog, real code, limits stated. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The published blog post to cross-post (and its repo, if it has code) |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| Canonical URL | The blog's live public URL; the cross-post waits until it is live |
| Tags | Up to 4 dev.to tags in use for the topic, by follower count and recent use |
| Series | An existing dev.to series for related posts, so episodes link together |
| What lands | Top dev.to posts on the topic: length, structure, code density |

Sources: the blog and repo, dev.to's public API and tag pages.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet. The canonical URL must be live before anything else happens.
3. [judgement] Shape the article: problem → steps with real code from the repo → result → limits → try it. Trim company-blog intro text; keep it hands-on.
4. [judgement] Title (plain, says what the reader will do) and description; two title options.
5. [script] Front matter: title, published: false, tags (≤ 4), canonical_url, series, cover_image.
6. [judgement] Run the claim rules on every line; check code blocks match the repo.
7. [script] Cover image 1000x420, rendered at 2x; official logo; look at it.
8. Hand-off ⛔: fact sheet, titles, front matter, body, cover. After a yes, create it on dev.to as an unpublished draft, or save as a Draft in the content hub.
9. ⛔ Publish only after an explicit yes; record the live URL.

## Final format (keep it intact)
Template: `format/article-template.md`. Worked example: write your own in `examples/<customer>.md` (not included). (No reference cover is included; follow the image rules.)

```
---
title: <What the reader will do or learn, plain>
published: false
description: <one sentence>
tags: <tag1>, <tag2>, <tag3>, <tag4>      ← max 4
canonical_url: <company blog URL>          ← required
series: <series name, if any>
cover_image: <1000x420 cover, rendered 2x>
---
<Problem, two or three sentences>
## Steps            ← real code from the repo, version stated
## Result           ← the measured outcome from the fact sheet
## Limits           ← what it doesn't do yet
## Try it           ← repo link; "Originally published on <company blog>"
```

## Rules (general, dated)
- Fact sheet first. Every claim maps to a source row; anything that doesn't is cut, not softened. Never invent features, numbers, outcomes, or what a video or demo shows.
- Cut on sight: industry-wide claims ("most agents forget everything"), assumptions about what other teams do or how they work today ("still done by hand"), competitor claims without a sourced, fair comparison, unsourced superlatives, hype words.
- Describe the problem the way the people who have it would (a logistics team, an SRE), in plain words. No jargon the reader must decode ("fragile scripts", "postmortem").
- No filler framing: not "the same problem keeps coming up", not "the business opportunity extends beyond X". Say it directly: "the same challenge exists in support, incident response and finance".
- No personal names for end customers ("the customer"). No oddly specific numbers; use a number only when it is sourced and is the point.
- Don't introduce terms the post hasn't set up; text and image use the same words.
- Do only what was asked: one post on one platform means exactly that. On edits, change only what was asked.
- Every post is shown with its image and hashtags; never present text alone or wait to be asked.
- The image matches the hook; when the hook changes, update the image headline to match.
- Official logo only (light logo on dark, dark on light), brand colours, one accent colour.
- Render at 2x, check nothing crosses the margins or is clipped, then look at the PNG. Refined, never harsh: rounded corners, soft 1 px borders, no dashed or dotted borders, no saturated alarm boxes.
- Labels are full sentences. Show what the product does, not a message sent to a customer; no internal ops language.
- Publish on the company blog first; the dev.to copy sets canonical_url to it so search credit goes to the company.
- At most 4 tags; related posts go in a dev.to series so they link together.
- Hands-on: problem, steps with real code, result, limits.
- Create drafts with published: false; never publish without a yes.
- Never post the same text in two places without the canonical link.

## Approval gates
- ⛔ The canonical blog is live and approved.
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.

## Outputs
- Fact sheet, the article with front matter, the cover (HTML + 2x PNG)
- An unpublished dev.to draft or a Draft in the content hub
- A run record in profile-<customer>/runs/21-post-devto.md

## Next action
- Comments → problem-signals; the same blog → post-linkedin, post-x, post-reddit.
- Every correction → a dated rule here or in the run record.
