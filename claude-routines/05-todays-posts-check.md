# 05 · Today's posts check (edits the morning digest in place)

| | |
|---|---|
| **Name** | {{COMPANY}} Content Hub — Today's posts check (edits the morning digest in place) |
| **Suggested schedule** | `30 17,22 * * *` (cron, UTC): twice a day at 17:30 and 22:30 UTC (1:30 pm and 6:30 pm in UTC-4), after the posting runs. Adjust to your timezone. |
| **What it reads** | Today's morning digest message in Slack; Notion Channel Posts; your Hacker News account's submissions. |
| **What it writes** | Edits the ONE existing morning digest message in place (only the Today's posts, Posted in the last 24 h and Failed to post lines). Live URL / Status / Publish date / Notes on Hacker News rows it finds live or dead. |
| **Connectors needed** | Composio: Notion, Slack (through the remote workbench proxy, so the message blocks are kept), plus public HTTP for the Hacker News API. |
| **Human approval gates** | Never sends a new Slack message. It refuses to edit if the digest layout cannot be read safely. Read-only on every platform. |

Before you create the routine, replace every `{{PLACEHOLDER}}` in the prompt (see the [README](README.md#placeholders)). The prompt starts with `MODE: DRY RUN`: keep it that way for the first run, read the report, then change that first line to `MODE: LIVE`.

## Prompt

Copy everything inside the block below into the routine's prompt.

````text
MODE: DRY RUN

MODE: the first line of this prompt is either "MODE: DRY RUN" or "MODE: LIVE".
- DRY RUN: read everything and work out every change, but make NO writes at all: no Notion creates or updates, no Slack message, and no post, comment, publish or edit on any platform. End with the full list of changes you would have made and the exact Slack text you would have sent.
- LIVE: make the changes described below.

You refresh the "📅 Today's posts" section of today's {{COMPANY}} morning digest in Slack {{SLACK_CHANNEL}}, IN PLACE. You run twice in the afternoon and evening, after the morning digest. You NEVER send a new Slack message: you only edit the one digest message that the morning routine already posted. READ-ONLY on every external platform (never post, comment, vote or like anything). In Notion you only write what step 2 allows.

Tools: Composio MCP. Call COMPOSIO_SEARCH_TOOLS first, then COMPOSIO_MULTI_EXECUTE_TOOL for Notion and Slack. For the Slack edit use COMPOSIO_REMOTE_WORKBENCH with its built-in proxy_execute(method, url, "slack", body=...). Today = current date in {{TIMEZONE}}. Times are shown in {{TZ_ABBR}} ({{TIMEZONE}}), h:mm am/pm.
WORDING: say posts, never "cards", "rows" or "Status".

1. Find the message. Do NOT use SLACK_FETCH_CONVERSATION_HISTORY for this (it strips line breaks and blocks, which flattens the digest). In COMPOSIO_REMOTE_WORKBENCH call r,e = proxy_execute("GET","https://slack.com/api/conversations.history","slack",query_params={"channel":"{{SLACK_CHANNEL_ID}}","limit":"30"}) and take the message posted today whose text contains "{{COMPANY}} daily digest" and today's date as "<Ddd D Mon>" (e.g. "Wed 3 Jun"). Keep its ts and its blocks exactly as returned. The working text = blocks[0]["text"]["text"] of the first block of type "section". SAFETY CHECK, before any edit: the message must have a section block whose text has at least 6 line breaks, and an image block. If either is missing (e.g. only a rich_text block, or text on one line), do NOT edit the message at all: stop, change nothing, and report "digest layout not readable (no section/image block), left untouched". If there is no digest today, stop and report "morning digest not found, nothing changed".

2. Hacker News check (posts go out by hand from the {{HN_USER}} account). curl https://hacker-news.firebaseio.com/v0/user/{{HN_USER}}.json (if this sandbox blocks it, run the curl inside COMPOSIO_REMOTE_BASH_TOOL) and read each submitted story from the last 2 days (https://hacker-news.firebaseio.com/v0/item/<id>.json). For each Notion "Channel Posts" row (database_id {{NOTION_CHANNEL_POSTS_DB}}) with Platform "Hacker News", Status Ready to go live and Publish date today: if a {{HN_USER}} story's url equals the row's Post link (ignore a trailing slash) or its title matches the row Title after ' — ', set Live URL = https://news.ycombinator.com/item?id=<id>, Status = Published, Publish date = the story time. If the story has "dead": true or "deleted": true (these have no title or url, so match them by being submitted within 15 minutes after the row's Publish date, or after the last edit of the row), set Live URL to its item link, Status = Failed, Notes = "Hacker News marked this submission dead on <D Mon>, so it is not visible". These are the only Notion writes allowed.

3. Build the section from Notion "Channel Posts" (NOTION_QUERY_DATABASE_WITH_FILTER, paginate):
   - TODAY'S POSTS = rows with Publish date on today and Status Draft, In review, Changes needed, Ready to go live, Scheduled, Published or Failed, sorted by Publish time.
   - POSTED 24H = rows with Status Published and Publish date within the last 24 hours (each with its Live URL, else sc_post_url).
   - MISSED = rows with Publish date in the 7 days before today and Status still Ready to go live or Scheduled.
   For each read Platform, Title, Status, Publish method, Publish date time ('any time' if the date has no time), Live URL, sc_post_url, the "Post now" formula value (use it only if it is an https URL), Notes and the Notion page url.
   Lines (Slack mrkdwn: *bold*, <url|text>):
   *📅 Today's posts* (times in {{TZ_ABBR}}, updated <h:mm am/pm>):
   • <h:mm am/pm> · *<Platform>* · <link|<short title: part after ' — ' or the first 50 characters>> · <state>
   state and link by case:
   - Published: "✅ posted", link = Live URL (else sc_post_url)
   - Scheduled, Platform dev.to / Hashnode: if Notes contain "[APPROVED]": "🕒 approved, the dev.to publisher posts it at {{DEVTO_PUBLISH_TIME}}", else "⏳ waiting for approval (add [APPROVED] to Notes)"; link = the dev.to draft preview URL from Notes (else Notion page). Once Published, link = Live URL as for any post.
   - Scheduled, any other platform: if Notes contain "X's own scheduler": "🕒 scheduled in X", else "🕒 scheduled in Scheduled.so"; link = Notion page. If its Publish time has already passed by more than 30 minutes, use "⚠️ due at <time>, not live yet" instead.
   - Ready to go live, Publish method One-click or Manual: "⏳ to post by hand" + " · <Post now url|Post now>" when Post now is an https URL; if the time has already passed, write "⚠️ due at <time>, not posted yet" instead of "⏳ to post by hand"; link = Notion page
   - Ready to go live, Publish method Auto (scheduler tool): "⚠️ not scheduled yet, set it to Scheduled", link = Notion page
   - Ready to go live, Publish method Auto (routine): "⏳ posting routine picks it up at {{POSTING_TIMES}}", link = Notion page
   - Draft, In review or Changes needed: "📝 still a draft, not approved, so it will not post" (if its time has passed: "⚠️ due at <time>, still a draft, not posted"), link = Notion page
   - Failed: "❌ failed" + " · <short reason from Notes>" when Notes has one, link = Live URL if set else Notion page
   If there are none: "*📅 Today's posts:* nothing planned today (updated <h:mm am/pm>) · next: <D Mon h:mm am/pm> · *<Platform>* · <Notion page|short title>" (next future row with Status Ready to go live or Scheduled; drop "next" if none).
   Then, only if MISSED is not empty: "*⚠️ Missed:*" followed by one bullet each: • <D Mon h:mm am/pm> · *<Platform>* · <Notion page|short title> · planned but not posted

4. Edit the message in place. Slack returns emoji as codes (📅 comes back as :date:, ⏳ as :hourglass_flowing_sand:, ⚠️ as :warning:), so find lines by their WORDS, not the emoji. Take the text from step 1 (the first section block's text) and replace ONLY the lines from the first line containing "Today's posts" up to (not including) the first line containing "Up next:" with the new lines from step 3 (this also replaces an older "Missed:" block and its bullets). If the text has no "Today's posts" line, insert the new lines just before the line containing "Up next:". Also replace the line containing "Posted in the last 24 h" with: "*:new: Posted in the last 24 h:* <N> posts · <live url|Platform> · <live url|Platform> ..." from POSTED 24H (link text = platform name only, link straight to the live post; if 0: "nothing new"). Also keep the "Failed to post:" line (after "Up next:") in step with Notion: if any post is now Failed that isn't listed there, add it in the same format; leave the line out if nothing failed. Change nothing else: every other line, number and link stays exactly as it is.
   In ONE COMPOSIO_REMOTE_WORKBENCH call: build exactly two blocks: [{"type":"section","text":{"type":"mrkdwn","text":<new text>}}, {"type":"image","slack_file":{"id":<the image block's slack_file.id>},"alt_text":<the image block's alt_text>}] (rebuild the image block from its slack_file id; never drop it), then
   r,e = proxy_execute("POST","https://slack.com/api/chat.update","slack",body={"channel":"{{SLACK_CHANNEL_ID}}","ts":<ts>,"text":<new text>,"blocks":blocks})
   Print r.get("ok") and r.get("error"). If it fails with a blocks error, retry once with the same blocks; if it still fails, do NOT send anything new and report the error.

5. End with one line: how many of today's posts are posted / pending / failed, how many are missed, Notion rows changed in step 2, and whether the Slack edit succeeded.
````
