---
name: post-stackoverflow
description: Use to prepare a Stack Overflow answer (help first, never promotion) to a real, matching question, or a self-answered Q&A where none exists, for any company. The only input is the customer profile, plus the question or source piece; the skill finds questions, tags, facts and links live. SO bans AI-generated answers and has no posting API, so the output is a researched brief a person writes and posts by hand.
---

# 20 · Post: Stack Overflow

## Purpose
Help someone with a real problem on Stack Overflow, fully, in the answer itself, so the answer is worth keeping even without a link. Where a product question has no answer on SO yet, prepare a self-answered Q&A. The live rules for a customer's posts may sit in their own rules page; when the run record names one, read it first and let it win over this file.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, naming, voice, what it does well |
| `source` (per-run trigger) | A live SO question that matches what the product does, or a source piece (doc, repo) that answers a question nobody has asked yet |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Facts for the post | The source itself: README, blog, docs, video transcript or description, the signal thread |
| Public links | The live, public URL of each piece (blog, doc, repo, video); never a private repo or a preview link |
| Naming and voice | The profile, the company site and its recent posts |
| Brand | Official logo files and colours from the company's brand kit or site; never a redrawn logo |
| Matching questions | Stack Exchange API search on the category's tags and the problem's terms; unanswered and recent first |
| Existing answers | What's already said on that question, so the answer adds something |
| Version details | The product version and config keys the answer depends on, from docs and code |
| Current SO policy | The help center pages on self-promotion and on AI-generated content, read each time |

Sources: Stack Exchange API (read only), the SO help center, the product's docs and code.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] Read the source in full. Write the fact sheet: `| # | Claim we may make | Source (file/URL + line or timestamp) |`. Every sentence in the post (and on the image) must map to a row. If the source is missing, ask for it; never guess.
2. [script] Collect the links; check each one resolves and is public. Note anything not live yet.
3. [script] Find questions that truly match; skip any where the product isn't a real answer to what was asked.
4. [judgement] Research brief: the direct answer, the steps, the code or config (with version), why it works, what to watch for. Facts only from the fact sheet.
5. [script] Run any code or commands in the brief against the stated version; note the result.
6. [judgement] Decide on a link: none by default; one optional further-reading link only when it adds runnable proof, with the disclosure line.
7. Hand-off ⛔: the brief, the test result, the question link. The person writes the answer in their own words, tests it, and posts it.
8. ⛔ The person posts by hand and records the live URL.

## Final format (keep it intact)
Template: `format/answer-template.md`. Worked example: write your own in `examples/<customer>.md` (not included). (SO answers are text and code; no image.)

```
Question: <link>  ·  Tags: <tags>  ·  Asked: <date>  ·  Existing answers: <n>

Answer (written by the person posting):
<One-line direct answer>
1. <Step> + code block (version stated)
2. <Step> + code block
3. <Step> + code block
<Why it works, two sentences>
<What to watch for>
[Optional] A runnable version: <url>
Disclosure: I work at <company>.
```

## Rules (general, dated)
- Fact sheet first. Every claim maps to a source row; anything that doesn't is cut, not softened. Never invent features, numbers, outcomes, or what a video or demo shows.
- Cut on sight: industry-wide claims ("most agents forget everything"), assumptions about what other teams do or how they work today ("still done by hand"), competitor claims without a sourced, fair comparison, unsourced superlatives, hype words.
- Describe the problem the way the people who have it would (a logistics team, an SRE), in plain words. No jargon the reader must decode ("fragile scripts", "postmortem").
- No filler framing: not "the same problem keeps coming up", not "the business opportunity extends beyond X". Say it directly: "the same challenge exists in support, incident response and finance".
- No personal names for end customers ("the customer"). No oddly specific numbers; use a number only when it is sourced and is the point.
- Don't introduce terms the post hasn't set up; text and image use the same words.
- Do only what was asked: one post on one platform means exactly that. On edits, change only what was asked.
- Only a real, matching question. Answer it fully without the link first.
- Stack Overflow bans AI-generated answers: the draft is a research brief, never text to paste. The person writes, tests and posts it.
- SO has no posting API; posting is by hand.
- Disclose the affiliation whenever the answer mentions or links the company's product: "Disclosure: I work at <company>."
- Where no question exists for a real product task, a self-answered Q&A is allowed; tick "Answer your own question".
- Code states the version and has been run.
- Answer the question as asked and name the trade-offs; if another tool fits better, say so.
- Replies drafted from live signals carry no links.

## Approval gates
- ⛔ Which question to answer.
- ⛔ The fact sheet, hooks, final text and image, shown together in chat, before any draft is saved to the content hub.
- ⛔ Scheduling or posting: only after an explicit "yes, schedule" / "yes, post" for that one post. Drafts stay Draft until then.

## Outputs
- The research brief with tested code, the question link, the disclosure line
- A Draft in the content hub (question link in properties; body = the brief)
- A run record in profile-<customer>/runs/20-post-stackoverflow.md

## Next action
- Repeated questions → docs gaps for the product team; a deep one → blog-writer.
- Every correction → a dated rule here or in the run record.
