---
name: post-reddit
description: Use to draft a Reddit post or comment about one source piece for any company, engineer to engineer, with disclosure and the subreddit's rules checked. The only input is the customer profile, plus the source piece (blog, repo, use case or live signal); the skill finds subreddits, rules, facts and links live. Drafts only; a person approves before anything is posted.
---

# 17 · Post: Reddit

## Purpose
Share something useful with a subreddit where the problem is discussed (what was built or learned, with specifics), disclosed, within that subreddit's rules, and worth discussing. Or answer a live thread helpfully. Never an ad. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The piece the post is about: a blog, repo, benchmark, use case, or a live Reddit thread to answer |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| The right subreddits | Where the problem is discussed: search Reddit for the problem's terms, rank by size, activity and fit |
| Each subreddit's rules | The sidebar, pinned posts and wiki: self-promotion policy, required flair, showcase or weekly-thread formats, link rules |
| What lands there | Top posts of the past year on the topic: titles, length, text vs link |
| The posting account | Its age and karma; new, low-karma accounts are often filtered automatically |

Sources: Reddit search and subreddit pages (the public JSON endpoints or the API), the source piece. Record if Reddit blocks access.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [script] Shortlist 1–3 subreddits; fetch their rules. Drop any that forbid the post; note required flair or format.
4. [judgement] Title: factual, specific, no clickbait, no emoji. Two options; recommend one.
5. [judgement] Body in this order: disclosure → the value (what we built or learned, with specifics and numbers from the fact sheet) → the link → an honest limit → a discussion question.
6. [judgement] Run the claim rules on every line; strip marketing words.
7. [judgement] For a reply to a live thread: answer their case in their terms, one concrete example, the why step by step; disclosure if the product is mentioned; no link.
8. [judgement] Image only if a chart or diagram genuinely helps; otherwise a text post.
9. Hand-off ⛔: fact sheet, subreddit + rule notes, title options, body. After a yes, save as a Draft in the content hub.
10. ⛔ Post only after an explicit yes for that subreddit; the poster stays in the thread for the first two hours to answer.

## Final format (keep it intact)
Template: `format/post-template.md`. Worked example: write your own in `examples/<customer>.md` (not included). (Reddit posts here are text; no reference image.)

```
Subreddit: r/<name>   Flair: <required flair or none>   Rules checked: <date>
Title: <factual, specific finding or question, no emoji>

<Disclosure, first line: "I work at <company> (we build <product>).">

<What we built or learned: 2–4 short paragraphs with real numbers and how they were measured>

<The link, once, labelled: "The model and code are open: <url>">

<Honest limit: what it doesn't do yet>

<Discussion question the subreddit can answer from experience>
```

## Rules (general, dated)
- Fact sheet first. Every claim maps to a source row; anything that doesn't is cut, not softened. Never invent features, numbers, outcomes, or what a video or demo shows.
- Cut on sight: industry-wide claims ("most agents forget everything"), assumptions about what other teams do or how they work today ("still done by hand"), competitor claims without a sourced, fair comparison, unsourced superlatives, hype words.
- Describe the problem the way the people who have it would (a logistics team, an SRE), in plain words. No jargon the reader must decode ("fragile scripts", "postmortem").
- No filler framing: not "the same problem keeps coming up", not "the business opportunity extends beyond X". Say it directly: "the same challenge exists in support, incident response and finance".
- No personal names for end customers ("the customer"). No oddly specific numbers; use a number only when it is sourced and is the point.
- Don't introduce terms the post hasn't set up; text and image use the same words.
- Do only what was asked: one post on one platform means exactly that. On edits, change only what was asked.
- Disclosure, always, in the body: say who you work for.
- Check each subreddit's self-promotion, flair and format rules before drafting (e.g. r/Python requires its Showcase format). Never post where the rules forbid it.
- Value first, link second, then an honest limit, then a question. Lead with something people can run or check.
- Title is factual: no clickbait, no emoji.
- Post from a named account with history; brand-new, low-karma accounts get filtered.
- Never post the same text in two subreddits or two platforms.
- Stay in the thread for the first two hours.
- Replies drafted from live signals carry no links; at most one line on where the product fits, only if true.
- If an image is used: official logo, 2x render, readable on a phone, no dashed borders.

## Approval gates
- ⛔ The subreddit choice and its rule notes.
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.

## Outputs
- Fact sheet, subreddit shortlist with rules and date checked, two titles, the body
- A Draft in the content hub (title, subreddit, flair in properties; body = exact post text)
- A run record in profile-<customer>/runs/17-post-reddit.md

## Next action
- Comments and questions on the post → public-signals and problem-signals.
- A good thread → post-hackernews or post-devto for the long form.
- Every correction → a dated rule here or in the run record.
