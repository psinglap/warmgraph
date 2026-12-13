---
name: post-x
description: Use to draft an X post, thread or reply about one source piece for any company. The only input is the customer profile, plus the source piece (blog, video, use case or live signal); the skill finds facts, links, brand and platform rules live. Drafts only; a person approves before anything is scheduled or posted.
---

# 18 · Post: X

## Purpose
Turn one source piece into an X post or thread (or a reply to a live signal) that stands on its own in the feed, every line backed by the source, with a branded image. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The piece the post is about: a blog, video or episode, use case, repo, or a live signal (a post to reply to) |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| The company handle | The company's X account from its site or profile |
| What works | The company's and competitors' recent threads: length, images, hashtags, replies |
| The thread to reply to | For a signal: the whole post, its question, code and numbers, and earlier replies |
| The sister LinkedIn post | If one exists, so both tell the same story in the same order |

Sources: the source piece, the company site, GitHub, YouTube, X search, X's limits (280 characters per post on a standard account; every link counts 23).

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [judgement] Two options for post 1: hook plus image, readable alone. Recommend one.
4. [judgement] The thread: 3–6 posts, one point each, in the same order as the LinkedIn version if there is one; the last post carries links, the follow line and hashtags.
5. [judgement] Run the claim rules on every post.
6. [script] Count every post (≤ 280, links = 23). Show the counts.
7. [judgement] Image or link card in post 1: an attached image replaces the link preview card. Say which and why.
8. [script] Image: 1080x1350 or 1200x675 (landscape needs its own layout), rendered at 2x; text readable on a phone; look at the PNG.
9. [judgement] For a reply to a signal: answer their situation in their own terms; a small reframe; one concrete example step by step (what to do, why, what happens on failure); at most one natural line on where the product fits; format and length follow the post.
10. Hand-off ⛔: fact sheet, both openers, every post with its count, image path. After a yes, save as a Draft (posts separated by `---`, image after post 1).
11. ⛔ Schedule or post only after an explicit yes; afterwards record the live URL.

## Final format (keep it intact)
Template: `format/thread-template.md`. Image layout: a 1080x1350 portrait card with the logo top-left, a product/series kicker, a two-line headline that repeats the hook, a one-line subtitle, one illustration, three numbered points and a footer CTA with the domain. Worked example: write your own in `examples/<customer>.md` (not included).

```
1/ <Intro or hook in one line> 🧵
   <The first episode / main point in one or two lines>
   [image 1080x1350 at 2x, or the video card]                      ≤ 280
---
2/ <Problem, as the people who have it would say it>               ≤ 280
---
3/ <Rest of the problem or the cost of a missed step>              ≤ 280
---
4/ How <product> handles it:
   • <what it does>  • <what it does>  • <what it does>            ≤ 280
---
5/ And when something breaks: • <recovery>  • <visibility>         ≤ 280
---
6/ <Label>: <link>   <Label>: <link>
   <Series line + next topic>. Follow @<handle> so you don't miss one.
   #Tag #Tag (3–4 max)                                             ≤ 280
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
- Post 1 stands alone. For a launch, the intro goes first and the first episode sits in the same post, not two posts later.
- Keep the full story: the thread covers the problem, what the product does and the links, not just a teaser.
- Hashtags are expected: 3–4, only where they fit, usually in the last post.
- Follow line uses the plain @handle.
- Schedulers that post from rich text (e.g. a Notion page) turn a linked label into "label - URL" on X, so a bare URL used as link text prints twice. Use a short label as the link text.
- Avoid a link in post 1 when reach matters; links go in a later post. If the video card is wanted in post 1, the image can't also show there.
- Replies to signals: open like a person (vary the opener), reuse their example, explain the why step by step, one line on where the product fits only if true; no pitch, no links unless asked. Use cases in a reply are illustrations, not a fixed list.
- Posting through the X API is paid per post; don't build automation on it without the owner's go-ahead.

## Approval gates
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.
- ⛔ Any reply posted to someone else's thread.

## Outputs
- The fact sheet, two openers, the thread with per-post counts, the image (HTML + 2x PNG)
- A Draft in the content hub (posts separated by `---`, image after post 1)
- A run record in profile-<customer>/runs/18-post-x.md

## Next action
- Same source → post-linkedin, post-youtube, developer channels (post-reddit, post-hackernews, post-devto).
- After it is live: record the URL; replies and quotes feed public-signals.
- Every correction → a dated rule here or in the run record.
