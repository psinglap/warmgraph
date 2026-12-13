# Slack digest: what lands in your channel

Two messages a day, and they are **edited in place** through the day instead of sending new ones, so the channel
stays quiet. Every message is also written to the **💬 Slack digest preview** database in Notion first. Start in
preview-only mode, read the previews for a few days, then switch the routine to sending.

| Message | Sent by | When (suggested) | Edited later by |
| --- | --- | --- | --- |
| 📊 **Daily digest**: engagement, today's posts, pipeline | [01 morning engagement digest](../claude-routines/01-morning-engagement-digest.md) | 06:00 | [05 today's posts check](../claude-routines/05-todays-posts-check.md) at 13:00 and 18:00 |
| 📡 **Live signals**: conversations to reply to, with drafts | [02 live signals digest](../claude-routines/02-live-signals-digest.md) | 06:30 | [laptop job](../laptop-job/) at 07:10 (adds X, LinkedIn, YouTube) |

Writing rule for every digest: say *posts, conversations, drafts*, never "cards" or "rows". Links to live posts go
straight to the post; things not live yet link to Notion.

> The examples below use Mozie as the example company, with made-up numbers, to show the format only.

---

## 📊 Daily digest (06:00)

```text
📊 Mozie daily digest · Tue 8 Dec
12,480 social impressions (▲ +1,236 since yesterday) across 41 live posts · 2,310 website page views (▲ +188) ·
6 posts planned this week, 2 on hold until their blog, docs or repo goes live

🆕 Posted in the last 24 h: 3 posts · X · LinkedIn · dev.to

📅 Today's posts (updated through the day in this same message):
  • 9:00 am · LinkedIn · Replaying a day of events in 30 seconds · 🕒 scheduled
  • 9:12 am · dev.to · Why per-record ordering is enough · 🕒 approved, the dev.to publisher posts it
  • 10:00 am · Hacker News · Ask HN: How do you test consumer rebalancing? · ⏳ to post by hand · Post now
  • 1:00 pm · Reddit · How do you size partitions for bursty traffic? · ⏳ posting routine picks it up at 1 pm

⏳ Up next: 4 scheduled · 3 ready to go live · 5 in review · 1 changes needed · open pipeline
📈 Top movers: X · Replay demo +540 · LinkedIn · Footprint benchmark +312
🏆 Top content: blog "Ordering without a global lock" (418 reads) · repo mozie-examples (212★)
👉 Content Hub in Notion: all posts & pipeline · 📡 Live signals
```

At 13:00 and 18:00 the *today's posts check* routine rewrites only the 📅 block: ✅ posted (with the live link),
⚠️ missed, ❌ failed with the reason.

## 📡 Live signals (06:30, then 07:10 from the laptop)

```text
📡 Mozie live signals · Tue 8 Dec
🆕 New today: 5 conversations (searched 38 phrases from 12 Notion tags). Each has a draft reply in Notion:
edit it, post it yourself, then move it to Engaged.

🔴 High
  • Reddit · "Anyone tried Mozie for edge ingestion?" (14 upvotes, 9 comments) · Reply  answer the footprint question · draft
🟡 Medium
  • Stack Overflow · Consumer lag spikes after deploy (3 votes) · Answer  explain rebalance pause · draft
  • GitHub · Exactly-once with retries in the Go client (open issue) · Reply  share the idempotency pattern · draft
  • X · "What do you use instead of a heavy broker for local dev?" (22 likes) · Reply  short thread, no pitch · draft
  • YouTube · Benchmarking message brokers on a laptop (1.2k views) · Reply  add the p99 caveat · draft
Hacker News: nothing worth engaging today.

💬 Replies on our posts: 2
  • LinkedIn · Replay demo · 1 unanswered: "does this work with schema changes?"
  • X · Footprint benchmark · 2 unanswered

✅ Engaged since the last digest: 3
⏳ Still pending: 4 (2 drafted · 2 not started) · ⌛ 1 expired unanswered today

👀 Competitor watch: one launch, one pricing post.
  • Competitor A · New managed tier (X, 7 Dec) · cheaper entry plan · 310 likes
  • Competitor B · Blog: "Why we rewrote our storage layer" (blog, 7 Dec)
  So what for us: their storage post asks the same footprint question we answer; reply on their HN thread.

_Updated 7:14 am: X, LinkedIn and YouTube checked from the laptop._
Open the Live signals board
```

## 🎉 Live today (18:00, optional)

```text
🎉 Live today · Tue 8 Dec
3 posts went live today
  • LinkedIn · Replaying a day of events in 30 seconds · 820 impressions so far
  • dev.to · Why per-record ordering is enough
  • Reddit · How do you size partitions for bursty traffic?
Nothing failed today ✅
```

---

## Where the format is defined

- The exact line-by-line format is inside each routine's prompt: section **C** of
  [01](../claude-routines/01-morning-engagement-digest.md) and step **8** of
  [02](../claude-routines/02-live-signals-digest.md). Change it there.
- The GitHub Actions version ([`github-actions/hub.py`](../github-actions/hub.py), functions `engagement_text`,
  `due_text`, `live_text`) writes the same three messages to the Notion preview database without using a Claude
  plan.
