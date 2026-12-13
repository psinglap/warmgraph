# Warmgraph

**Find the conversations that matter, reply well, and publish on time.**

A free, open-source go-to-market loop for developer products. Claude does the searching, drafting, publishing and
reporting; a person decides what gets said.

🌐 **Website:** https://psinglap.github.io/warmgraph/ · 📋 **Notion template:** [duplicate it](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242) ·
💬 **Slack digest:** [slack-digest/](slack-digest/) · 🤖 **Routines:** [claude-routines/](claude-routines/) ·
💻 **Laptop job:** [laptop-job/](laptop-job/)

> **What we believe about GTM**
> 1. GTM is conveying your positioning as accurately and honestly as possible. No sales skill involved.
> 2. Credibility is way more important than sales.
> 3. Put yourself in the other person's shoes and figure out what they want.
>
> So posts go out only when the proof (blog, doc, repo) is live, Honest-only tags never pitch, replies help first,
> benchmarks show where you lose, and a person approves everything public.

<p align="center"><img src="docs/assets/loop.svg" alt="Warmgraph loop: 0 Map the market, 1 Listen, 2 Find, 3 Draft, 4 Approve (a person), 5 Publish, 6 Report, and engagement loops back to the tags" width="100%"></p>

## Example: from thousands of repos to one honest blog

<sub>Illustrative: Mozie is the example product; Competitors A–C and all the numbers are made up. In a real run every number links to its source.</sub>

Give the app a product website (`mozie.app`; for this example, picture it as an open-source vector database). It:

1. **Searches issues across all public GitHub repos** for the problems users describe: *"slow index rebuild"*
   2,410 issues (▲ 2.4× since 2024), *"recall drops at scale"* 1,876, *"memory on small boxes"* 1,302.
2. **Tracks adoption** for 11 competitor repos: stars, 12-month growth, PyPI and npm downloads.
3. **Collects 23 published benchmarks**, each with the hardware, dataset and settings it was run with:

   | Metric | Competitor A | Competitor B | Competitor C |
   |---|---|---|---|
   | p95 query latency, 1M vectors | 4 ms (32 vCPU, in memory) | 9 ms (8 vCPU, disk) | not published |
   | Recall@10, 10M vectors | 0.95 (HNSW, m=32) | not published | 0.91 (IVF, 4096 lists) |
   | Rebuild after 1M updates | **not published** | **not published** | **not published** |

4. **Finds the gap:** the fastest-growing complaint is one no vendor measures. Suggested benchmark: rebuild time
   after 1M updates, all four databases, one 8 vCPU machine, a public repo anyone can rerun.
5. **Drafts the blog** on the Notion board: *"How long does a vector index take to rebuild after a million updates?
   We measured four databases on the same machine."* Outline: the problem in users' words with linked issues; the
   setup; results, **including the two cases where Mozie is slower**; how to choose. It stays **Draft**, and its
   Go-live gate shows ⛔ until the benchmark repo is public.

---

## 📋 The Notion board

[Duplicate the template](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242), or build it from the schema in [notion-template/](notion-template/README.md).

| Board | What's on it | Who writes |
|---|---|---|
| **Signal tags** | What to listen for: pain, switching, use cases, tech, moments, mentions of you | You |
| **Live signals** | Conversations found each morning, each with a draft reply. New → Drafted → Engaged / Skipped | Routine 02, laptop job; people engage |
| **🧩 Problems & use cases** | Recurring problems found across signals; Blog / Doc / Code URL are the single source of truth for links | Routine 03; people move the Stage |
| **Channel Posts** | One card per platform version of a post. Draft → In review → Ready to go live → Published | Claude drafts, people approve, routine 04 publishes |
| **Problem threads** | Public threads behind each problem, with help-first comment drafts | Routine 03 |
| **📈 Engagement Log** | One row per platform per day, with daily change | Routine 01 or GitHub Actions |
| **💬 Slack digest preview** | Every Slack message, written here first | Routines 01, 02, 05 |
| **📌 Playbook** | Posting and reply rules per platform ([playbook/](playbook/README.md)) | People edit, Claude follows |

## 💬 The Slack digest

Two messages a day. Later runs **edit the same message** instead of posting new ones. Full format and examples:
[slack-digest/](slack-digest/README.md).

```text
📊 Mozie daily digest · Tue 8 Dec                         📡 Mozie live signals · Tue 8 Dec
12,480 social impressions (▲ +1,236) · 41 live posts      🆕 New today: 5 conversations. Each has a draft reply
🆕 Posted in the last 24 h: 3 posts · X · LinkedIn          in Notion: edit it, post it yourself, move it to Engaged.
📅 Today's posts                                          🔴 High
  • 9:00 am · LinkedIn · Footprint benchmark · ✅ posted     • Reddit · "Anyone tried Mozie for…" · Reply · draft
  • 10:00 am · Hacker News · Ask HN · ⏳ by hand · Post now 🟡 Medium
⏳ Up next: 4 scheduled · 3 ready · 5 in review             • Stack Overflow · Consumer lag spikes · Answer · draft
📈 Top movers: X · Replay demo +540                       💬 Replies on our posts: 1 unanswered
👉 Content Hub in Notion                                   👀 Competitor watch · So what for us: …
                                                          Updated 7:14 am: X, LinkedIn, YouTube checked from the laptop.
```
<sub>Mozie as the example company, with made-up numbers, to show the format.</sub>

## 🤖 The Claude routines

Eight scheduled prompts, in plain English, each with its schedule, what it reads and writes, connectors, approval
gates and a `DRY_RUN` mode. Paste them into [claude.ai/code/routines](https://claude.ai/code/routines) (or Claude
Code's `/schedule`) and fill the `{{PLACEHOLDERS}}`. Details: [claude-routines/](claude-routines/README.md).

| # | Routine | Suggested time | What it does |
|---|---|---|---|
| 01 | [Morning engagement digest](claude-routines/01-morning-engagement-digest.md) | 06:00 | Stats on every live post, Engagement Log, 📊 Slack digest (once) |
| 02 | [Live signals digest](claude-routines/02-live-signals-digest.md) | 06:30 | Searches Reddit, HN, Stack Overflow, GitHub, dev.to, YouTube by tag; quality gate; draft replies; competitor watch; 📡 Slack digest |
| 03 | [Developer problems](claude-routines/03-developer-problems.md) | 07:00 | Signals → recurring problems; threads with comment drafts; moves posts whose blog or repo went live |
| 04 | [Posting](claude-routines/04-posting.md) | 09:00 · 13:00 · 17:00 | Publishes approved cards (Reddit, dev.to / Hashnode, LinkedIn); writes back Live URL or Failed + reason |
| 05 | [Today's posts check](claude-routines/05-todays-posts-check.md) | 13:30 · 18:30 | Rewrites only the 📅 block of the morning digest: posted, missed, failed |
| 06 | [dev.to publisher](claude-routines/06-devto-publisher.md) | 09:12 | Publishes a saved dev.to draft on its day, only with `[APPROVED]` in Notes |
| 07 | [Reddit removal watcher](claude-routines/07-reddit-removal-watcher.md) | 08:40 · 16:40 | Detects removed posts, explains why, queues retries when the account is ready |
| 08 | [Daily profile builder](claude-routines/08-daily-profile-builder.md) | 05:23 | Daily Reddit / Stack Overflow reputation tasks with drafts; releases paused posts |

Safety rules every routine follows: read-only on social platforms, drafts only, nothing public without a person's
approval, one Slack message per day per digest (later runs edit it), and every write mirrored to Notion.

## 💻 The laptop job

Cloud routines can't search X or LinkedIn by keyword, so a launchd job runs Claude Code headless with Chrome in
your own logged-in browser at 07:10 (again at 18:10 if the morning run didn't finish). Full prompt, runner, plist and
install steps: [laptop-job/](laptop-job/README.md). What it does, in order:

1. Finds this morning's 📡 Slack message (stops with `RESULT: NOT_READY` if it isn't there yet).
2. Loads existing links and active Signal tags from Notion.
3. Opens one Chrome tab and **reads** X and LinkedIn search results from the last 24 h. No clicks, likes, replies or
   typing; the only click allowed is LinkedIn's "Copy link to post" to capture a URL.
4. Reads competitor posts on X and the replies on your own posts (which are still unanswered).
5. Adds YouTube backup results, fetched with your API key by a small script; the key stays on the laptop and is
   never passed to Claude.
6. Applies the quality gate: on-topic, some traction, not a bot, ad or job post, max 5 per platform.
7. Creates Live signals rows with draft replies, then **edits the same Slack message**. It never sends a new one.
8. Ends with `RESULT: DONE`, `NOT_READY` or `FAILED <reason>`. Test with `DRY_RUN=1 ./run.sh`.

---

## What's in this repo

| Folder | What it is |
|---|---|
| [`notion-template/`](notion-template/) | The board: every database, property, status and formula, and the approval flow |
| [`slack-digest/`](slack-digest/) | Exact format of each Slack message, with examples |
| [`claude-routines/`](claude-routines/) | 8 routine prompts + setup guide and placeholder list |
| [`laptop-job/`](laptop-job/) | X / LinkedIn / YouTube job: `prompt.md`, `run.sh`, `yt_search.py`, launchd plist |
| [`playbook/`](playbook/) | Posting and reply rules per platform, learned from running this daily |
| [`skills/`](skills/) | 24 GTM skills: customer profile → market map → signals → one per platform |
| [`gtm-phases/`](gtm-phases/) | The 18-phase research and pitch method |
| [`github-actions/`](github-actions/) | Stats, engagement log, digest previews and posting without a Claude plan |
| [`app/`](app/) | The Warmgraph app: enter a URL, watch the market map agents run (FastAPI, Postgres, Next.js, Chrome extension, MCP) |
| [`docs/`](docs/) | The website (GitHub Pages) |

## Status

| Part | Status | Notes |
|---|---|---|
| Notion board, Playbook, Slack digest | ✅ Ready | Ran daily in production for weeks (140+ conversations triaged, 140+ posts tracked on 9 platforms) before being made generic |
| Claude routines | ✅ Ready | Fill placeholders, run each once with `DRY_RUN` |
| Laptop job | ✅ Ready (macOS) | Needs Chrome logged in to X and LinkedIn, laptop awake |
| GitHub Actions version | ✅ Ready | Reddit and dev.to / Hashnode posting; LinkedIn, X, YouTube via a scheduler tool |
| Skills, GTM phases | ✅ Ready | Bring your own customer profile |
| Warmgraph app | 🧪 Beta | 125 backend tests pass, web type-checks; runs locally, deploy files included |

## Get started

1. **[Duplicate the Notion board](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242)** (setup notes in [notion-template/](notion-template/)), share it with your Notion connection,
   copy the database ids.
2. **Add 10–20 Signal tags** and edit the **Playbook** with your names and voice.
3. **Connect your accounts in Composio**: Notion, Slack, Reddit, dev.to, GitHub, Google Analytics, YouTube.
4. **Create the routines** from [claude-routines/](claude-routines/), run each with `DRY_RUN`, then turn it on.
5. Optional: install the [laptop job](laptop-job/) for X and LinkedIn, and run the [app](app/) for the market map.

You bring your own accounts and keys. No credentials, data or company information ship with this repo.

## License

MIT. See [LICENSE](LICENSE).
