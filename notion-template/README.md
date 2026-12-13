# Notion board template

The Content Hub runs in Notion: one place for every signal, draft, post and number. People work on the boards;
the [Claude routines](../claude-routines/) and the [laptop job](../laptop-job/) read and write them.

**➡️ [Open the Warmgraph Content Hub template](https://psreadingsmartnotes.notion.site/Warmgraph-Content-Hub-99892cda4ba88332aacd01b622f22242)**

How to get your own copy:

1. Open the link above (log in to Notion first).
2. Click the **Duplicate** icon at the top right of the page.
3. Pick the workspace to copy it into. You get an empty copy with every board, status, formula and the
   [Playbook](../playbook/) page.

Or build it yourself from the schema below.

## What's inside

```
🛰️ Content Hub
├── Signal tags              what to listen for            ← found live from your URL + persona; people add more
├── Live signals             conversations + draft replies ← routine 02 + laptop job write, people engage
├── 🧩 Problems & use cases  recurring problems            ← routine 03 writes, people move the Stage
├── Channel Posts            every post, every platform    ← Claude drafts, people approve, routine 04 publishes
├── Problem threads          public threads per problem    ← routine 03 writes help-first comment drafts
├── 📈 Engagement Log        one row per platform per day  ← routine 01 / GitHub Actions write
├── 💬 Slack digest preview  every Slack message, first    ← routines 01, 02, 05 write
└── 📌 Playbook              posting and reply rules       ← people edit, Claude follows
```

## The approval flow

```
Signal tags ──► Live signals (New) ──► person edits draft, posts by hand ──► Engaged
                     │
                     └─ patterns ──► Problems & use cases ──► blog / code / doc go live (URLs set here)
                                                │
                                                ▼
                   Channel Posts: Draft ──► In review ──► Ready to go live ──► Published
                                             (person)        (person)          (routine, only if
                                                                                Go-live gate = ✅)
```

Nothing goes public without a person: replies are posted by hand, and a post is only published after someone moves
it to **Ready to go live**. The **Go-live gate** formula blocks any post whose linked blog, doc or code isn't live
yet.

## Schema

### Signal tags
| Property | Type | Notes |
|---|---|---|
| Tag | title | e.g. "Consumer lag", "Switching from <incumbent>" |
| Active | checkbox | only active tags are searched |
| Group | select | 🟢 Us · 🔥 Pain · 🔁 Switching · ⚡ Use cases · 🛠️ Tech · 📣 Moments · 🤖 Agents |
| Phrases | text | search phrases, comma separated, in the words users actually write |
| Exclude | text | words that mean the match is noise |
| Platforms | multi-select | X, LinkedIn, Reddit, Hacker News, Stack Overflow, GitHub, dev.to / Hashnode, YouTube |
| Priority | select | High · Medium · Low |
| Honest-only | checkbox | the product doesn't solve this: reply with the honest pattern, never pitch |
| Signals | relation | ↔ Live signals |

### Live signals
| Property | Type | Notes |
|---|---|---|
| Signal | title | short plain summary |
| Status | status | New → Drafted → Engaged / Skipped |
| Platform | select | same list as tags |
| Link, Our link | url | the conversation; our reply once posted |
| Author, Followers, Engagement | text / number | who and how much traction |
| Posted, Found, Engaged on | date | Engaged on is filled the morning after a card moves to Engaged |
| Tags | relation | ↔ Signal tags |
| Relevance | select | 🔴 High (mentions of you) · 🟡 Medium · ⚪ Low |
| Why | text | one line on why it matters |
| Suggested action | select | Reply · Quote · Like · Answer · Skip |
| Draft reply | text | written by Claude following the Playbook, section 6 |
| In digest | checkbox | ticked once an engaged conversation was reported in Slack |
| Age | formula | hours since posted |

### 🧩 Problems & use cases
| Property | Type | Notes |
|---|---|---|
| Title | title | the problem in the user's words |
| Stage | status | Draft → Ready for content → Content in progress → In review → Ready to go live → Live |
| Section | select | Real issues · Use cases |
| Priority, Priority why | select / text | P1 = publish first |
| Product today | select | Solved today · Partly · Not a fit (= honest-only) |
| Fit | select | We win · Contested |
| Core message, Our answer | text | what every post on this problem says |
| Blog URL, Doc URL, Code URL | url | **single source of truth for links**: posts and threads read these |
| Open issues, Stack Overflow questions, HN stories | number | how often the problem comes up |
| Posts, Threads | relation | ↔ Channel Posts, ↔ Problem threads |

### Channel Posts
| Property | Type | Notes |
|---|---|---|
| Title | title | |
| Status | status | Draft · In review · Changes needed · Ready to go live · Scheduled · Published · Failed |
| Platform | select | LinkedIn, X, YouTube, Reddit, Hacker News, StackOverflow, Blog, Website Docs, dev.to / Hashnode, GitHub |
| Asset | select | Post · Blog · Doc · Code |
| Problem | relation | ↔ Problems & use cases |
| Links to | select | Blog · Doc · Code: which piece of the problem the post links to |
| Go-live gate | formula | `✅` when the linked piece has a URL on its problem page, `⛔ … not live yet` otherwise |
| Post now | formula | one-click link for Hacker News submit or the Stack Overflow question |
| Why, Series, Post type, Target, Social account, Publish method | text / select | |
| Post link, Content link, Live URL | url | |
| Due date, Publish date | date | due = ready by; publish = when it goes out |
| Owner, Reviewer | person | |
| Notes | text | review notes, never published |
| Impressions, Reactions, Comments, Shares, Post Clicks, Views, Avg time (s), Stars, Forks | number | filled by the stats routine |
| Prev impressions / reactions / comments | number | yesterday's snapshot, for daily change |

The **page body of a card is exactly what gets published.** For Reddit, the first line is `Title: …`. For X threads,
separate posts with `---`.

### Problem threads
Thread (title) · Status (Waiting for blog → To review → Changes needed → Approved → Posted / Skipped) · Problem ↔ ·
Live signal → · Platform · Link · Repo or place · Opened · Last activity · Why it fits · Draft comment ·
Comment link · Target account · Source (Backfill · Live signal · Weekly search)

### 📈 Engagement Log
Entry (title) · Date · Platform (incl. "All platforms") · Live posts · Impressions · Reactions · Comments · Shares ·
Clicks · Δ of each · Top posts · Summary · Engagement rate (formula, %)

### 💬 Slack digest preview
Message (title) · Date · Type (📊 Daily engagement · 📅 Due today · 🎉 Live today · 📡 Live signals) ·
Slack text · Would post to · Status (Preview only · Sent to Slack)

## After duplicating

1. Share the page with your Notion integration (Composio or the Notion connector Claude uses).
2. Copy each database's id (open it as a full page; the 32-character id is in the URL) into the placeholders
   listed in [claude-routines/README.md](../claude-routines/README.md).
3. Fill **Signal tags**: the [problem-signals skill](../skills/problem-signals/SKILL.md) generates them live from your
   website URL and persona (phrases taken from real issue titles and questions). Anyone can add or edit a tag by hand.
4. Edit the **Playbook** page: your names, voice, words to avoid.
