---
name: problem-threads
description: Use to group the public issues and threads behind each developer problem or use case (the ones that led to a GitHub use case and a blog) on that problem's page, with a help-first draft comment per thread that uses the problem's current blog and code links. Backfills once from developer-problems (02) and target-companies (07) issue lists plus a fresh search, then grows from live signals (09). Drafts only.
---

# 23 · Problem threads

## Purpose
Live signals (09) are single conversations for daily replies. A **problem** is many threads that together justify one GitHub use case and one blog. This skill keeps those threads on the problem's page, so that when the code goes public and the blog goes live, the team can comment on all of them at once, with the right links, and nothing depends on memory.

## Where it lives
- One **Problems & use cases** database in the content hub: one page per row of 02 and 04, holding Blog URL and Code URL (the link source of truth), shown as a board by **Stage**: Draft → Ready for content → Content in progress → In review → Ready to go live → Live.
- Every problem page shows, by its page layout (not hand-added blocks), its threads and its social posts as lists, so no problem is a loose page.
- One new table, **Problem threads**: Thread, Link, Platform, Repo or place, Opened, Last activity, Problem (relation), Target account, Why it fits, Draft comment, Status (Waiting for blog → To review → Changes needed → Approved → Posted / Skipped), Comment link, Source (Backfill / Live signal / Weekly search), Live signal (relation), plus rollups Blog link and Code link from the problem page.
- Each problem page shows a filtered view of its threads. Live signals stay untouched; a matching live signal is copied in, never moved.

## Steps
1. [script] Backfill: take 02's example issues and 07's "most recent issues" for the problem. Expect most to be old: also run a fresh search (GitHub open issues updated in the last 12 months, Stack Overflow, Hacker News, Reddit) with the problem's phrases.
2. [judgement] Keep only threads that are open, not locked, active in the last 12 months, and really about the problem (drop personal to-do repos, bots, resolved-as-unrelated, different product's own bug). Record the author's company when it is a target account.
3. [judgement] Write the draft comment (rules below) when the problem reaches Content in progress; until then the thread is listed without a draft. Status = Waiting for blog until the blog is live.
4. [script] Daily: a live signal whose tag links to a problem page gets a copy row (Source = Live signal).
5. [script] Daily go-live check: repo public? blog live? On change, update the problem page Stage and links, move its threads to To review, and post one short digest only when something changed.
6. [judgement] Weekly: several new signals on a problem no page covers → Candidate problem with drafts from 02, 13, 14 and the post skills (drafts in the hub only).

## Comment rules (dated)
- Comment on any platform, GitHub included, but never in an advertising tone: answer their situation in their numbers, or ask a genuine question; link the blog or repo only as "a measured example", in the last line.
- Competitor-owned repos (the incumbent's or a competitor's own client/tracker): help only, no product line, no link.
- Skip closed, locked or older-than-12-months threads (last activity); they still count in the volume.
- Never state a cause or fact from a thread you have not fully read.
- One row per thread: a thread that fits two problems gets one row linked to both, never two rows (two rows means two comments on the same issue). Check links across the whole table after parallel backfills.
- Links come from the problem page, never typed: a private or not-yet-live blog is a `{BLOG}` marker filled at review; the code link is used once public.
- When any link moves (private → public repo, artifact → dev → prod blog), update the problem page first, then every connected card, post property and post text, the same day.

## Approval gates
- ⛔ Every comment: drafts only; a person approves and posts.
- ⛔ Turning on the go-live check and the problems digest.

## Outputs
- Problem threads table and a view on each problem page
- A run record in profile-<customer>/runs/23-problem-threads.md
