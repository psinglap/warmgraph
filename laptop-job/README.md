# Laptop job: X and LinkedIn signals

Cloud routines cannot see X or LinkedIn search without paid scrapers, and they should never sign in to your social accounts. So this one job runs on **your own Mac**, in **your own Chrome**, where you are already signed in. It runs Claude Code headless (`claude -p --chrome`), reads search results, saves the best conversations to Notion as drafts, and edits the live signals message that cloud routine 02 posted in Slack that morning.

## What it does, step by step

Read this before you install it. This is every action the job takes, in order.

1. **Finds today's Slack message.** Reads the last 30 messages in `{{SLACK_CHANNEL_ID}}` and looks for today's message that starts with "📡 {{COMPANY}} live signals" (posted by cloud routine 02).
   - Not there yet: stops with `RESULT: NOT_READY` (launchd tries again at the next run).
   - Already updated by the laptop today: stops with `RESULT: DONE`.
2. **Loads what is already known** from Notion: existing links in **Live signals** (so nothing is saved twice) and the active tags in **Signal tags**.
3. **Opens ONE new Chrome tab** (it never touches your other tabs) and reads, in this order:
   - **a. X search, last 24 h:** `https://x.com/search?f=live&q=…` with your `{{X_QUERY}}`, newest first, no retweets, English. Scrolls about 8 times and reads each post's link, time, engagement and text.
   - **a2. X search for agent conversations:** the same with `{{X_AGENT_QUERY}}` (delete this step if you don't need it).
   - **b. LinkedIn content search, past 24 h:** `https://www.linkedin.com/search/results/content/?keywords=…` with `{{LINKEDIN_QUERY}}`, sorted by date. **b2.** The same with `{{LINKEDIN_AGENT_QUERY}}`.
   - **The one allowed click.** LinkedIn hides post links. Only for a post that already passed the quality gate, Claude clicks that post's "Open control menu" (⋯) button, then the menu item **"Copy link to post"**, and reads the link from a clipboard capture. It never clicks any other menu item (Save, Report, Follow and so on). If the link can't be captured, the post is left out and the digest says "LinkedIn: n worth a look, link not captured".
   - **c. Competitor watch on X:** a search for posts from `{{COMPETITOR_X_HANDLES}}` since yesterday (no replies).
   - **c2. Replies on your posts:** opens each of your own X or LinkedIn posts listed under "💬 Replies on our posts" in the Slack message, reads the replies (scrolling only), and counts which ones your account has not answered yet.
   - **d. Closes the tab.**
   - **e. YouTube:** Claude does NOT open YouTube. `yt_search.py` already searched it with your API key before Claude started, and the results are pasted at the end of the prompt as data.
   - If X or LinkedIn shows a login page, a block or won't load: stops, changes nothing, `RESULT: FAILED <reason>`.
4. **Quality gate.** A conversation is kept only if ALL are true: really on-topic for a tag (by meaning, not just the word); some traction (X: 3+ likes or 2+ replies; LinkedIn: 3+ reactions or 2+ comments; YouTube: 50+ views or 2+ comments; mentions of {{COMPANY}} or {{PRODUCT}} always count); not a bot, promotion, job post, course or competitor marketing; you can add something useful; not already in Live signals. At most 5 per platform. Zero is a valid result.
5. **Creates Notion rows.** One new row in **Live signals** per kept conversation, with Status **New** and a **draft reply** written by following section 6 of your playbook page (`{{NOTION_PLAYBOOK_PAGE}}`). Nothing is posted: a person edits the draft and posts it by hand.
6. **Edits the ONE Slack message from step 1** (it never sends a new message). It only changes: the "New today" count and list (adds X, LinkedIn and YouTube items), the "X and LinkedIn: added when checked live from the laptop." line, the competitor watch section, and the "Replies on our posts" section (drops posts whose replies are all answered). It leaves Engaged and Still pending as they are, keeps every link, and adds a last line: "_Updated h:mm am/pm: X, LinkedIn and YouTube checked from the laptop._"
7. **Prints a summary** and one last line, exactly one of:
   - `RESULT: DONE` → run.sh writes `.done-YYYY-MM-DD` and no further runs happen today
   - `RESULT: NOT_READY` → the cloud digest isn't posted yet; the next scheduled run tries again
   - `RESULT: FAILED <reason>` → nothing was changed; check the log

**What it never does:** like, reply, repost, follow, connect, type into a page or submit anything on X or LinkedIn; send a new Slack message; use any tool other than the list in `run.sh`; see your YouTube key.

## When it runs

`com.warmgraph.x-linkedin-signals.plist` starts `run.sh` at **7:10 am and 6:10 pm Mac local time**. If the Mac was asleep at that time, launchd runs it once when the Mac wakes. After the first `RESULT: DONE` of the day, later runs exit at once. Pick a morning time that is after cloud routine 02 has posted.

Each run is killed after 25 minutes at most (`alarm 1500` in `run.sh`).

## Files

| File | What it is |
|---|---|
| `run.sh` | The wrapper launchd runs: done-marker check, fills the date placeholders, runs the YouTube search, unsets the keys, then runs Claude Code with an allow-list of tools and a timeout |
| `prompt.md` | The instructions Claude follows (the steps above) |
| `yt_search.py` | YouTube Data API search for the last 72 h, prints JSON. The key never reaches Claude |
| `com.warmgraph.x-linkedin-signals.plist` | The launchd schedule |
| `signals.env.example` | Names of the variables for `~/.config/warmgraph/signals.env` |

## Install

You need: macOS, Google Chrome with the **Claude in Chrome** extension, signed in to X and LinkedIn in that Chrome; Claude Code (`claude`) on your PATH and logged in; the Composio connector (for Slack) and the Notion connector enabled in Claude Code; cloud routine 02 already running.

1. **Copy the files**
   ```sh
   mkdir -p ~/.config/warmgraph/x-linkedin-signals/logs
   cp run.sh prompt.md yt_search.py ~/.config/warmgraph/x-linkedin-signals/
   chmod +x ~/.config/warmgraph/x-linkedin-signals/run.sh
   cp signals.env.example ~/.config/warmgraph/signals.env
   chmod 600 ~/.config/warmgraph/signals.env
   ```
2. **Fill in `~/.config/warmgraph/signals.env`**: `YOUTUBE_API_KEY` and `YT_QUERIES` (optional; without a key the YouTube part reports "failed" and the rest still runs).
3. **Fill the placeholders in `~/.config/warmgraph/x-linkedin-signals/prompt.md`** (one-time edit). `run.sh` fills the date ones (`{{TODAY_ISO}}`, `{{TODAY_LONG}}`, `{{TODAY_SHORT}}`, `{{YESTERDAY_ISO}}`, `{{NOW}}`, `{{DRY_RUN}}`) and refuses to run while any other `{{…}}` is left.

   | Placeholder | Example / where it comes from |
   |---|---|
   | `{{COMPANY}}`, `{{PRODUCT}}`, `{{CATEGORY}}` | Your company, product, and a short category ("an open-source vector database") |
   | `{{SLACK_CHANNEL_ID}}` | Slack channel ID (channel details → bottom of the About tab) |
   | `{{NOTION_LIVE_SIGNALS_DS}}`, `{{NOTION_SIGNAL_TAGS_DS}}` | Data source IDs (`collection://…`) of your duplicated Live signals and Signal tags databases (Notion database → ⋯ → Manage data sources → Copy data source ID) |
   | `{{NOTION_PLAYBOOK_PAGE}}` | ID of your "📌 Playbook: how Claude works with posts" page |
   | `{{COMPANY_X_HANDLE}}` | Your X handle without @ |
   | `{{COMPANY_LINKEDIN_PAGE}}` | Your LinkedIn company page URL |
   | `{{X_QUERY}}` | `("your product" OR yourcompany OR "category phrase" OR "competitor alternative")` |
   | `{{X_AGENT_QUERY}}` | A second X query in the same form, or delete step a2 |
   | `{{LINKEDIN_QUERY}}`, `{{LINKEDIN_AGENT_QUERY}}` | `"your product" OR "category phrase" OR "competitor cost"` |
   | `{{COMPETITOR_X_HANDLES}}` | `(from:competitor1 OR from:competitor2 OR from:competitor3)` |

4. **Install the schedule**
   ```sh
   sed "s|/Users/YOU|$HOME|g" com.warmgraph.x-linkedin-signals.plist > ~/Library/LaunchAgents/com.warmgraph.x-linkedin-signals.plist
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.warmgraph.x-linkedin-signals.plist
   launchctl print gui/$(id -u)/com.warmgraph.x-linkedin-signals | head -20
   ```

## Test with DRY_RUN=1 first

```sh
cd ~/.config/warmgraph/x-linkedin-signals && DRY_RUN=1 ./run.sh
```

A dry run does everything except write: it opens Chrome and reads X and LinkedIn, but creates no Notion rows and doesn't edit Slack. It prints what it would have written. It ignores the done marker and the "already updated" check, so you can run it at any time. Logs are in `~/.config/warmgraph/x-linkedin-signals/logs/YYYY-MM-DD.log`.

To force a real run now: `launchctl kickstart gui/$(id -u)/com.warmgraph.x-linkedin-signals`

## Stop it

- **Skip today:** `touch ~/.config/warmgraph/x-linkedin-signals/.done-$(date +%F)`
- **Stop it for good:**
  ```sh
  launchctl bootout gui/$(id -u)/com.warmgraph.x-linkedin-signals
  rm ~/Library/LaunchAgents/com.warmgraph.x-linkedin-signals.plist
  ```
- **Stop a run that is going now:** `pkill -f "claude -p --chrome"`
