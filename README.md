# Warmgraph

**Pre-sales customer engagement from live signals.**

Warmgraph finds the people already describing the problem you solve, on Reddit, Hacker News, GitHub, Stack Overflow,
dev.to, YouTube, X and LinkedIn, and helps you show up with an honest, useful answer before they ever talk to sales.
Claude does the searching, drafting, publishing and reporting; a person approves every word. Free and open source.

🌐 **Website:** https://psinglap.github.io/warmgraph/ · 📋 **Notion template:** [duplicate it](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242) ·
💬 **Slack digest:** [slack-digest/](slack-digest/) · 🤖 **Routines:** [claude-routines/](claude-routines/) ·
💻 **Laptop job:** [laptop-job/](laptop-job/)

> **How Warmgraph thinks about pre-sales**
> - **Your positioning, told straight, is the whole job.** No sales script, no pitch deck voice.
> - **Earn trust first; pipeline follows.** A credible answer today beats a pushy one that gets ignored.
> - **Start from what they need, not what you sell.** Read their setup, their words, their deadline, then help.
>
> So posts go out only when the proof (blog, doc, repo) is live, Honest-only tags never pitch, replies help first,
> benchmarks show where you lose, and a person approves everything public.

<p align="center"><img src="docs/assets/loop.svg" alt="Warmgraph loop: 0 Map the market, 1 Listen, 2 Find, 3 Draft, 4 Approve (a person), 5 Publish, 6 Report, and engagement loops back to the tags" width="100%"></p>

## Example: from thousands of repos to one honest blog

<sub>A real run on public data, pulled from GitHub on 13 Dec 2026. Warmgraph is not affiliated with any project named here. The blog below is an outline only: no results until the benchmark is run.</sub>

Give the app a product website: **qdrant.tech** (Qdrant, an open-source vector database written in Rust). It:

1. **Searches issues on GitHub** for the problems users describe. 33,116 issues anywhere on GitHub mention
   *"vector database"*. Across the five main open-source vector databases (Qdrant, Milvus, Weaviate, Chroma,
   pgvector): *"memory"* 11,657 issues, *"index build"* 2,180, *"recall"* 707, *"OOM"* 563, and *"filter" + "slow"*
   315, which is **the fastest-growing: 102 in the last 12 months vs 44 the year before (▲ 2.3×)**.
2. **Tracks adoption** of each competitor's main repo (GitHub stars today): Milvus 46,860 · Chroma 29,872 ·
   pgvector 24,016 · Weaviate 16,993 (Qdrant itself: 36,016).
3. **Collects the published benchmarks**, with who ran them and how:

   | Project | Publishes a performance benchmark? | Where | Who runs it |
   |---|---|---|---|
   | Qdrant | Yes | [qdrant/vector-db-benchmark](https://github.com/qdrant/vector-db-benchmark) | the vendor, on its chosen setup |
   | Milvus | Yes | [zilliztech/VectorDBBench](https://github.com/zilliztech/VectorDBBench) | Zilliz (the company behind Milvus) |
   | Weaviate | Yes | [weaviate/weaviate-benchmarking](https://github.com/weaviate/weaviate-benchmarking) | the vendor |
   | Chroma | No performance benchmark repo found | – | – |
   | pgvector | No benchmark repo found | – | – |

4. **Finds the gap:** the fastest-growing complaint is slow filtered search, and every published benchmark is run
   by a vendor on its own setup. Suggested benchmark: filtered search on all five, one machine, one public dataset,
   a public repo anyone can rerun.
5. **Drafts the blog** on the Notion board: *"Filtered vector search gets slow: we ran five databases on the same
   machine."* Outline: the problem in users' words, with linked GitHub issues; the setup; results, **including every
   case where Qdrant is slower**; how to choose. It stays **Draft**, and its Go-live gate shows ⛔ until the
   benchmark repo is public.

---

## 📋 The Notion board

[Duplicate the template](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242), or build it from the schema in [notion-template/](notion-template/README.md).

| Board | What's on it | Who writes |
|---|---|---|
| **Signal tags** | What to listen for: pain, switching, use cases, tech, moments, mentions of you. Found live from your website URL and your persona; anyone can add more | Auto (from your URL + persona) and people |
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

**Message 1 · 📊 Daily digest**, posted at 6:00 and edited at 13:00 and 18:00 as posts go live:

<p align="center"><img src="docs/assets/slack-daily.svg" alt="Slack message from Content Hub: daily digest with impressions, today's posts, up next, top movers" width="100%"></p>

**Message 2 · 📡 Live signals**, posted at 6:30 and edited at 7:10 when the laptop job adds X, LinkedIn and YouTube:

<p align="center"><img src="docs/assets/slack-signals.svg" alt="Slack message from Content Hub: live signals with conversations by priority, each with a draft reply" width="100%"></p>

<sub>Format only: a vector-database team as the example, with made-up numbers and no real company.</sub>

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
2. **Generate your Signal tags** from your website URL and persona (the [problem-signals skill](skills/problem-signals/SKILL.md) finds them live), add any of your own, and edit the **Playbook** with your names and voice.
3. **Connect your accounts in Composio**: Notion, Slack, Reddit, dev.to, GitHub, Google Analytics, YouTube.
4. **Create the routines** from [claude-routines/](claude-routines/), run each with `DRY_RUN`, then turn it on.
5. Optional: install the [laptop job](laptop-job/) for X and LinkedIn, and run the [app](app/) for the market map.

You bring your own accounts and keys. No credentials, data or company information ship with this repo.

## License

MIT. See [LICENSE](LICENSE).
