---
name: post-youtube
description: Use to draft YouTube metadata for one company video (title, description, chapters, links, hashtags, thumbnail) for any company. The only input is the customer profile, plus the video the metadata is for; the skill finds the transcript, facts, links and brand live. Drafts only; a person approves before the video's metadata is changed or published.
---

# 22 · Post: YouTube

## Purpose
Give one video a title, description, chapters and thumbnail that say exactly what the video shows, rank in search, and point viewers to the code and the write-up. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The video (file or URL), plus its series if it has one |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| What the video shows | The transcript or captions, with timestamps; watched, not assumed |
| Chapters | Topic changes in the transcript, with start times |
| The channel | The company channel, its playlists and series, and which videos are public |
| Search terms | YouTube search suggestions and top videos for the topic |

Sources: the video and its captions, the YouTube channel, YouTube Data API (read), the source blog and repo.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess. For a video, every claim cites a timestamp.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [judgement] Title ≤ 60 characters that states the outcome; two options.
4. [judgement] Description: the first two lines repeat the hook (they show in search) → what this video shows, only this video → chapters → labelled links → series line → hashtags.
5. [script] Chapters from the transcript, real timestamps only (YouTube needs the first at 0:00, at least three, each at least 10 seconds).
6. [judgement] Run the claim rules on every line.
7. [script] Thumbnail 1280x720 (2x render, under YouTube's file-size limit): at most 5 words, high contrast, the logo icon; look at it at small size.
8. Hand-off ⛔: fact sheet with timestamps, title options, description, chapters, thumbnail.
9. ⛔ Change the live video's metadata or publish only after an explicit yes; a community post or channel post about it follows post-linkedin rules.

## Final format (keep it intact)
Template: `format/description-template.md`. Thumbnail layout: a dark 1280x720 frame with an accent bar and product label top-left, a two-line series title, a short episode subtitle, one large one-word episode title, and one simple flow diagram on the right. Worked example: write your own in `examples/<customer>.md` (not included).

```
Title: <outcome the viewer sees, ≤ 60 chars>

<Hook line 1: the problem or scenario>                 ← lines 1–2 show in search
<Hook line 2: what the product does about it here>

<What this video shows: 2–4 sentences, timestamp-backed, this episode only>

Chapters
0:00 <Intro>
m:ss <Chapter>
m:ss <Chapter>

<Label>: <code url>
<Label>: <blog url>
<Series line: "Episode n of <N> in <series>. Next: <topic>.">

#Tag #Tag #Tag                     ← YouTube shows the first three above the title
[Thumbnail 1280x720: ≤ 5 words · product or series label · one diagram · logo icon]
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
- Describe only what this video shows; check the transcript before naming a step. A series overview in one episode's description gives away the rest and won't match its thumbnail.
- Title ≤ 60 characters and states the outcome; the first two description lines repeat the hook.
- Thumbnail 1280x720, at most 5 words, high contrast, logo icon.
- Only public videos count as published; unlisted ones stay pending.

## Approval gates
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.
- ⛔ Any change to a video that is already public.

## Outputs
- Fact sheet with timestamps, title options, description with chapters, thumbnail (HTML + 2x PNG)
- A Draft in the content hub (description in the body, thumbnail attached)
- A run record in profile-<customer>/runs/22-post-youtube.md

## Next action
- The same video → post-linkedin and post-x (launch posts), post-reddit or post-hackernews if there is runnable code.
- Comments → public-signals.
- Every correction → a dated rule here or in the run record.
