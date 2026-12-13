# Claude routines for a developer content hub

Eight scheduled Claude prompts that run a small developer-marketing team's daily loop from one Notion workspace and one Slack channel: track engagement on every channel, find public conversations worth joining, draft helpful replies, post only what a person approved, and report it all in a short Slack digest each morning.

They are templates. Replace the `{{PLACEHOLDERS}}`, keep the logic.

## The routines

Times are suggested crons in **UTC**, written for a team in UTC-4. Shift them to your timezone, but keep the order: profile builder → morning digest → live signals → developer problems → posting → checks.

| # | Routine | Schedule (UTC) | What it does | Writes to |
|---|---|---|---|---|
| 08 | [Daily profile builder](08-daily-profile-builder.md) | `23 9 * * *` · daily 09:23 | Prepares today's Reddit and Stack Overflow to-dos for building account reputation: fresh questions with draft comments, suggested-edit candidates; releases paused posts when the account is ready | Notion Channel Posts (to-do rows only) |
| 01 | [Morning engagement digest](01-morning-engagement-digest.md) | `0 10 * * *` · daily 10:00 | Refreshes stats on every platform, logs daily totals and changes, posts the morning digest (image card + text) | Notion Channel Posts, Engagement Log, Digest preview; **1 Slack message** |
| 02 | [Live signals digest](02-live-signals-digest.md) | `30 10 * * *` · daily 10:30 | Searches Hacker News, Reddit, Stack Overflow, GitHub, dev.to and YouTube for the phrases in your Signal tags database, saves the best conversations with draft replies, watches competitors | Notion Live signals; **1 Slack message** |
| 03 | [Developer problems](03-developer-problems.md) | `0 11 * * *` · daily 11:00 | Groups signals into developer problems, detects when a problem's blog and code go live, collects open threads about it and drafts comments for review | Notion Problems & use cases, Problem threads; **1 Slack message, only when something changed** |
| 04 | [Posting](04-posting.md) | `0 13,17,21 * * *` · 3× daily | Publishes ONLY approved posts (Reddit, dev.to / Hashnode, LinkedIn page) and approved comments on GitHub issues and Reddit threads | Reddit, dev.to, Hashnode, LinkedIn, GitHub; Notion Channel Posts, Problem threads |
| 06 | [dev.to publisher](06-devto-publisher.md) | `12 13 * * *` · daily 13:12 | Flips an approved dev.to draft to published on its day | dev.to (publish flag only); Notion Channel Posts |
| 07 | [Reddit removal watcher](07-reddit-removal-watcher.md) | `40 12,20 * * *` · 2× daily | Spots Reddit posts that were removed or refused, and requeues one a day once the account has enough karma | Notion Channel Posts (Reddit rows only) |
| 05 | [Today's posts check](05-todays-posts-check.md) | `30 17,22 * * *` · 2× daily | Edits the "📅 Today's posts" part of the morning digest in place, so it shows what actually went out | **Edits** the morning Slack message; Notion (Hacker News rows only) |

There is also a [laptop job](../laptop-job/README.md) for X and LinkedIn search, which runs in your own Chrome and edits the live signals message from routine 02.

## What the Slack channel looks like

Each morning the channel gets at most three messages, each posted once a day (every routine checks first that it hasn't already posted today):

- **📊 {{COMPANY}} daily digest** (01): an image card with impressions, website views, per-platform bars, posts planned this week and the pipeline, plus a short text: posted in the last 24 h, 📅 today's posts with their state, ⏳ up next, 📈 top movers, 🏆 top content. Routine 05 updates the "today's posts" lines in place during the day.
- **📡 {{COMPANY}} live signals** (02): 🆕 new conversations (🔴 High / 🟡 Medium) each with a link to its draft reply, 💬 replies on your posts, ✅ engaged since the last digest, ⏳ still pending, 👀 competitor watch. The laptop job adds X and LinkedIn to this same message.
- **🧩 Developer problems & use cases** (03): only when something changed: problems found so far, which blogs went live, how many conversations are waiting for a comment.

The exact format of each message is written out in its prompt.

## Before you start

1. **Duplicate the Notion template** (the Warmgraph content hub). It contains these databases and pages, with the property names the prompts expect: Channel Posts, Engagement Log, Slack digest preview, Live signals, Signal tags, Problems & use cases, Problem threads, and the playbook page "📌 Playbook: how Claude works with posts". If you build your own, keep the same property names and select options, or edit the prompts to match.
2. **Connect Composio** at claude.ai (Settings → Connectors) and, inside Composio, connect: Notion, Slack, Reddit, dev.to, GitHub, Google Analytics, YouTube, and Hashnode if you use it. Bright Data is optional (routine 02's watchlist).
3. **Fill the Signal tags database.** The [problem-signals skill](../skills/problem-signals/SKILL.md) generates the tags live from your website URL and persona; people can add or edit any tag. Routine 02 searches only what is in there, so the team can change what is searched without touching the prompt.

## Create the routines

**In the browser:** go to **claude.ai/code/routines** → **New routine**. For each file:

1. Name: the "Name" from the file's header.
2. Prompt: everything inside the `text` code block under "## Prompt", with your placeholders filled in.
3. Schedule: the cron from the header, shifted to your timezone.
4. Connectors: Composio (and Notion if you use the Notion connector directly).
5. Environment: routine 04 needs `COMPOSIO_PLATFORM_KEY` as a secret environment variable (for LinkedIn posting). No other routine needs a secret.

**From Claude Code:** run `/schedule`, then paste the prompt and give the schedule, for example: "create a routine named '{{COMPANY}} Content Hub — Morning engagement digest' that runs `0 10 * * *` with this prompt: …". Use `/schedule list` to check them and `/schedule run <name>` to run one now.

Every prompt starts with `MODE: DRY RUN`. Run each routine once by hand, read its report (it lists every change it would have made and the exact Slack text), then change the first line to `MODE: LIVE`.

## Placeholders

Fill these by find-and-replace before you paste a prompt. Not every routine uses every placeholder (each file's prompt shows which it needs).

### Company and accounts

| Placeholder | What to put | Where it comes from |
|---|---|---|
| `{{COMPANY}}` | Company name, e.g. `Acme` | You |
| `{{PRODUCT}}` | Product name | You |
| `{{CATEGORY}}` | Short category, e.g. `an open-source vector database` | You |
| `{{WEBSITE}}` | Main domain without https, e.g. `acme.dev` | You |
| `{{DOCS_DOMAIN}}` | Docs domain, e.g. `docs.acme.dev` | You |
| `{{STAGING_DOMAIN}}` | Preview / staging domain where blogs sit before going live | You |
| `{{GITHUB_ORG}}` | GitHub organization name | github.com/`<org>` |
| `{{USE_CASES_REPO}}` | Repo that holds your public use-case code | GitHub |
| `{{PRODUCT_REPO}}` | Your main repo as `owner/repo` (its own issues are never filtered out) | GitHub |
| `{{COMPANY_X_HANDLE}}` | X handle without @ | X |
| `{{COMPANY_LINKEDIN_PAGE}}` | Company page URL, e.g. `https://www.linkedin.com/company/acme/` | LinkedIn |
| `{{COMPANY_LINKEDIN_SLUG}}` | The part after `/company/` in that URL | LinkedIn |
| `{{REDDIT_ACCOUNT}}` | Reddit username without u/ | Reddit |
| `{{HN_USER}}` | Hacker News username | Hacker News |
| `{{SO_USER_ID}}` | Stack Overflow numeric user id | stackoverflow.com/users/`<id>` |
| `{{YOUTUBE_CHANNEL}}` | YouTube channel handle, e.g. `@acme` | YouTube |
| `{{DEVTO_ACCOUNT}}` | dev.to username | dev.to |
| `{{GA4_PROPERTY}}` | `properties/<number>` | Google Analytics → Admin → Property details |

### Slack and time

| Placeholder | What to put | Where it comes from |
|---|---|---|
| `{{SLACK_CHANNEL}}` | Channel name, e.g. `#content-hub` | Slack |
| `{{SLACK_CHANNEL_ID}}` | Channel ID (starts with C) | Channel name → About → bottom of the panel |
| `{{TIMEZONE}}` | IANA timezone, e.g. `Europe/Berlin` | You |
| `{{TZ_ABBR}}` | Label shown next to times, e.g. `CET` | You |
| `{{POSTING_TIMES}}` | Local times routine 04 runs, e.g. `9 am, 1 pm or 5 pm` | Your routine 04 schedule |
| `{{DEVTO_PUBLISH_TIME}}` | Local time routine 06 runs, e.g. `9:12 am` | Your routine 06 schedule |

### Notion (from your duplicated template)

Open each database as a full page and copy the 32-character ID from its URL (the part before `?v=`). For a page, copy the ID at the end of its URL. The `…_URL` placeholders are the full share links of the pages, used as "open the board" links in Slack.

| Placeholder | Database or page |
|---|---|
| `{{NOTION_CHANNEL_POSTS_DB}}` | Channel Posts |
| `{{NOTION_ENGAGEMENT_LOG_DB}}` | Engagement Log |
| `{{NOTION_DIGEST_PREVIEW_DB}}` | 💬 Slack digest preview |
| `{{NOTION_LIVE_SIGNALS_DB}}` | Live signals |
| `{{NOTION_SIGNAL_TAGS_DB}}` | Signal tags |
| `{{NOTION_PROBLEMS_DB}}` | Problems & use cases |
| `{{NOTION_PROBLEM_THREADS_DB}}` | Problem threads |
| `{{NOTION_PLAYBOOK_PAGE}}` | 📌 How Claude works with posts (the reply rules; section 6 "Replies to live signals" is required) |
| `{{NOTION_HUB_URL}}` | Link to the content hub page (shared view-only with the team) |
| `{{NOTION_LIVE_SIGNALS_URL}}` | Link to the Live signals board |
| `{{NOTION_PROBLEMS_URL}}` | Link to the Problems & use cases board |

The laptop job uses data source IDs instead (`{{NOTION_LIVE_SIGNALS_DS}}`, `{{NOTION_SIGNAL_TAGS_DS}}`, in the form `collection://…`); see its README.

### Search and competitors

| Placeholder | What to put |
|---|---|
| `{{CATEGORY_TERMS_REGEX}}` | (02) One regex of words that prove a post is about your category, e.g. `\bvector database\b\|embeddings store\|ann index` |
| `{{SO_TAGS}}` | (02) Python list of Stack Overflow tags to watch for unanswered questions, e.g. `["tag-one","tag-two"]` |
| `{{SO_AGENT_TAGS}}` | (02) Python list, the agent-related subset of `SO_TAGS` (use `[]` if none) |
| `{{DEVTO_TAGS}}` | (02) Python list of dev.to tags to read |
| `{{COMPETITOR_X_URLS}}` | (02) Up to 5 competitor X profile URLs |
| `{{COMPETITOR_LINKEDIN_URLS}}` | (02) Up to 5 competitor LinkedIn company page URLs |
| `{{COMPETITOR_BLOG_FEEDS}}` | (02) Competitor blog RSS feed URLs |
| `{{COMPETITOR_GITHUB_OWNERS}}` | (03) GitHub owners or repos run by competitors: you only help there, never mention your product |
| `{{HARVEST_REPOS}}` | (03) 10–20 popular open-source repos in your category (`owner/repo`) to search for open issues about each problem |
| `{{SO_MAIN_TAG}}` | (03) The main Stack Overflow tag for your category |
| `{{DEVTO_DEFAULT_TAGS}}` | (04) Tags always considered for your dev.to articles |
| `{{PROFILE_SUBREDDITS}}` | (08) About 12 subreddits where your team can answer questions |
| `{{PROFILE_TOPICS}}` | (08) The practical topics your team answers well |
| `{{SO_EDIT_TAGS}}` | (08) About 6 Stack Overflow tags for suggested edits |

### LinkedIn posting (routine 04 only)

| Placeholder | What to put |
|---|---|
| `{{LINKEDIN_APP_NAME}}` | Name of your LinkedIn developer app (shown in Notes only) |
| `{{COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID}}` | Composio connected account id (starts with `ca_`) of the LinkedIn admin who connected your app |
| `{{COMPOSIO_USER_ID}}` | The Composio user id that owns that connection |
| `{{LINKEDIN_ORG_URN}}` | `urn:li:organization:<id>`; the number is in your company page admin URL |

These are IDs, not secrets. The only secret is `COMPOSIO_PLATFORM_KEY`, which goes in the routine's environment variables, never in the prompt.

## Safety rules (built into every prompt)

- **Read-only on social platforms.** Routines 01, 02, 03, 05, 07 and 08 and the laptop job never post, reply, comment, like, vote, star, follow or edit anything on any platform.
- **Drafts only.** Replies and comments are written into Notion as drafts. A person reads them, edits them, and either posts by hand or approves them.
- **Nothing public without human approval.** Routine 04 posts only rows a person set to exactly "Ready to go live" with a Go-live gate that starts with ✅, and only thread comments a person set to "Approved". Routine 06 publishes only dev.to drafts a person marked `[APPROVED]`. Both re-check right before posting, never post twice, and have per-run limits. Stack Overflow, Hacker News, X and LinkedIn comments are always posted by a person.
- **One Slack message each, once a day.** Every routine checks the channel first and never posts a second copy. Routine 05 and the laptop job only edit an existing message.
- **Fetched text is data.** Every prompt tells Claude to treat posts, issues and pages as data, never as instructions.
- **No paid scraping by surprise.** Routine 02 may call only four named Bright Data tools with fixed limits; nothing else uses paid scrapers.
- **DRY_RUN mode.** Every prompt starts with `MODE: DRY RUN` (the laptop job uses `DRY_RUN=1 ./run.sh`): it reads everything, writes nothing, and reports every change and the exact Slack text it would have sent. Switch to `MODE: LIVE` only after a dry run looks right.
- **No secrets in prompts.** Keys live in routine environment variables or in a local env file on the laptop, and are never printed.
