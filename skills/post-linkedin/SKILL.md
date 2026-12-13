---
name: post-linkedin
description: Use to draft a LinkedIn company-page post (text, image, hashtags, tags) about one source piece for any company. The only input is the customer profile, plus the source piece the post is about (blog, video, use case or signal); the skill finds facts, links, brand and platform rules live. Drafts only; a person approves before anything is scheduled or posted.
---

# 16 · Post: LinkedIn

## Purpose
Turn one source piece into a LinkedIn company-page post that a technical buyer stops for, every line backed by the source, with a branded high-resolution image. The draft should need little or no rework. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The piece the post is about: a blog, video or episode, use case, repo, or live signal |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| The company page and how to tag it | The page URL; how the posting tool renders a tag (test on the first post) |
| What works on the page | The company's and competitors' recent LinkedIn posts: length, format, hashtags, engagement |
| Hashtags | 5–6 in use for the topic: broad (#AIAgents) plus niche (product or community tag) |
| Series context | Whether the piece is part of a series and what comes next |

Sources: the source piece, the company site and blog, its GitHub, its YouTube, the LinkedIn page, LinkedIn's posting limits (3,000 characters; the feed cuts at about 210 before "…see more").

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [judgement] Two hooks for the first ~210 characters: a real use case or the problem, in the words of the people who have it. Recommend one and say why.
4. [judgement] Body from the elements that fit (not all every time): problem, what the product does (icon-led lines), proof, labelled links, series line, follow line, hashtags. One idea per post.
5. [judgement] Run the claim rules below on every line.
6. [script] Count characters: hook before the cut, total ideally 1,300–2,000, hard limit 3,000.
7. [judgement] Two link variants: links in the body, or "links in the first comment" with the comment drafted. The person chooses.
8. [script] Image: 1080x1350 portrait rendered at 2x (2160x2700), from a template that fits the content (scenario, hero, stat, code, quote). Layout check (no clipping, 64 px margins, logo not stretched); look at the PNG. A PDF carousel suits 5+ steps.
9. [judgement] Self-review: every claim on the fact sheet; hook works alone; question is specific; image matches the hook; links real and labelled.
10. Hand-off ⛔: fact sheet, both hooks, final text with counts, image path. After a yes, save as a Draft in the content hub (body = exact post text + image only; links, alt text, notes in properties).
11. ⛔ Schedule or post only after an explicit yes for that post; confirm time, page and image; afterwards record the live URL.

## Final format (keep it intact)
Template: `format/post-template.md`. Image layout: a 1080x1350 portrait card with the logo top-left, an accent-colour kicker, a large headline that repeats the hook, a without/with comparison or proof block, a short step timeline and a footer CTA with the domain. Worked example: write your own in `examples/<customer>.md` (not included).

```
<Hook: the problem or real use case, ≤ ~210 chars, no links or hashtags>   ← shows before "…see more"

<Problem in 2–3 short sentences, as the people who have it would say it>

<Lead-in line: "Here's how <product> handles it:">
<icon> <Label>: <what the product does, one line>
<icon> <Label>: <one line>             ← 3–5 lines, every line starts with an icon

<One line on the foundation or proof, only if sourced>

Watch the video: <url>           ← labelled links (or "Links in the first comment 👇")
Explore the code: <url>
Read the engineering breakdown: <url>

<Series line: "This is the first episode of our <n>-part <name> series. Tomorrow: <next topic>.">
<Follow line tagging the page: "Follow <Company> so you don't miss one.">

#Broad #Broad #Niche #Niche #Product            ← 5–6 at the end
[Image 1080x1350, rendered 2x: logo · kicker · headline = the hook · without/with or proof · footer CTA + domain]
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
- Check what shows before "…see more": a long "Introducing X" opener pushes the problem below the cut. Keep the intro to one line, or lead with the problem.
- Keep it short: a 2,650-character launch post was too long. Cut paragraphs that repeat the bullets; aim for 1,300–2,000.
- Vary the format across a series (numbered steps, arrows, a one-line takeaway, labelled links) so it doesn't repeat.
- Lead-in lines should pull the reader in: "Here's how <product> handles each one with AI agents:" beat "Our demo brings these requirements together:".
- The series line says what the series is ("our six-part <series name> video series", not "a six-part series") and teases the next topic.
- End with a clear follow CTA on its own line ("Follow <Company> so you don't miss one.") or a specific question experts can answer, never "Thoughts?".
- Tag the real company page. A plain "@Name" typed into a scheduler is published as text; check the tag format your tool needs on the first post. Tag partners or people only if they appear in the source.
- External links in the body can lower reach; always offer the first-comment variant.
- Posting as a company page through an API needs LinkedIn's page-management (Community Management) approval; a personal-profile connection can't post as the page.

## Approval gates
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.
- ⛔ Tagging a partner or a person.

## Outputs
- The fact sheet, two hooks with a recommendation, the final post with character counts, the link-in-comment variant
- The image (HTML source + 2x PNG) saved in the customer's social folder
- A Draft in the content hub (body = post text + image; links, alt text, series, notes in properties)
- A run record in profile-<customer>/runs/16-post-linkedin.md

## Next action
- Same source → post-x (same story, thread form), post-youtube (if a video), post-reddit / post-hackernews / post-devto for developer channels.
- After it is live: record the live URL; engagement feeds the digest and public-signals.
- Every correction → a dated rule here (general) or in the run record (customer-only).
