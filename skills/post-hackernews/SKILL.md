---
name: post-hackernews
description: Use to draft a Hacker News submission (title, URL, first comment) or a comment on a live HN thread, for any company. The only input is the customer profile, plus the source piece (repo, tool, blog or live thread); the skill finds facts, links and HN norms live. HN has no posting API; a person posts by hand after approval.
---

# 19 · Post: Hacker News

## Purpose
Put something technical in front of HN the way HN expects: a plain title, a link to the thing itself, and a first comment that explains it honestly, limits included. Or add a useful, disclosed comment to a thread where the problem is discussed. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | The piece to submit or the thread to answer: a runnable repo or tool, a technical blog, a benchmark, or a live HN thread |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| Prior submissions | HN Algolia search for the URL and topic: duplicates, past discussions, what drew comments |
| Threads to answer | HN Algolia search for the problem's terms (e.g. "which <category> tool for <metric>"), recent first |
| Current norms | HN's guidelines and Show HN rules, read each time |
| Last submission date | From the company's own HN account, to keep spacing |

Sources: HN Algolia API (read only), the HN guidelines and Show HN pages, the source piece.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [script] Search HN for the URL and topic; stop if it was submitted recently. Check the last company submission was at least a week ago.
4. [judgement] Choose the type: "Show HN" only for something people can run or try now; otherwise a plain link or a comment.
5. [judgement] Title ≤ 80 characters, plain and technical, no marketing words; two options.
6. [judgement] First comment: who we are (disclosure) → what it is → why we built it → how it works → limits → what feedback we want.
7. [judgement] Run the claim rules; remove anything that reads like a pitch.
8. [script] Build the "post now" link (news.ycombinator.com/submitlink with the URL and title prefilled) for the person to use.
9. Hand-off ⛔: fact sheet, title options, URL, first comment, the post-now link. The draft is a starting point the poster rewrites in their own voice.
10. ⛔ The person submits by hand, posts the first comment, and stays to answer; then records the live URL.

## Final format (keep it intact)
Template: `format/submission-template.md`. Worked example: write your own in `examples/<customer>.md` (not included). (HN is text only; no image.)

```
Title: <Show HN: > <what it is, plain, ≤ 80 chars>
URL:   <the thing itself: repo, tool, blog; never a landing page>

First comment:
I'm on the <company> team; we build <product, one plain line>.
<Why we built it: the problem in one or two sentences>
<How it works: two to four sentences, concrete>
<Limits: what it doesn't do yet, stated plainly>
<What feedback we want: one specific ask>
```

## Rules (general, dated)
- Fact sheet first. Every claim maps to a source row; anything that doesn't is cut, not softened. Never invent features, numbers, outcomes, or what a video or demo shows.
- Cut on sight: industry-wide claims ("most agents forget everything"), assumptions about what other teams do or how they work today ("still done by hand"), competitor claims without a sourced, fair comparison, unsourced superlatives, hype words.
- Describe the problem the way the people who have it would (a logistics team, an SRE), in plain words. No jargon the reader must decode ("fragile scripts", "postmortem").
- No filler framing: not "the same problem keeps coming up", not "the business opportunity extends beyond X". Say it directly: "the same challenge exists in support, incident response and finance".
- No personal names for end customers ("the customer"). No oddly specific numbers; use a number only when it is sourced and is the point.
- Don't introduce terms the post hasn't set up; text and image use the same words.
- Do only what was asked: one post on one platform means exactly that. On edits, change only what was asked.
- HN has no posting API. A person submits by hand from a prefilled link; never automate submissions or comments.
- HN is for conversation between people: the poster rewrites the draft in their own words and answers comments themselves.
- Title ≤ 80 characters, plain and technical. "Show HN" only for something people can run.
- Link the thing itself (the calculator, the repo), not a landing page. Lead with the limit you state openly.
- Disclosure in the first comment and in any comment that mentions the product.
- Space submissions at least a week apart; never ask for upvotes.
- Submit Tuesday to Thursday, 8–10 am US Eastern, and stay in the thread for the first two hours.
- Never post the same text on two platforms.

## Approval gates
- ⛔ The submit/no-submit call (duplicate check, spacing).
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.

## Outputs
- Fact sheet, title options, URL, first comment, the prefilled post-now link
- A Draft in the content hub (title, URL, first comment; status Draft)
- A run record in profile-<customer>/runs/19-post-hackernews.md

## Next action
- Comments → problem-signals and the product team; questions worth a long answer → blog-writer or post-devto.
- Every correction → a dated rule here or in the run record.
