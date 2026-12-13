# 04 · Posting (approved posts and thread comments)

| | |
|---|---|
| **Name** | {{COMPANY}} Content Hub — Posting (approved posts and thread comments) |
| **Suggested schedule** | `0 13,17,21 * * *` (cron, UTC): three times a day at 13:00, 17:00 and 21:00 UTC (9 am, 1 pm and 5 pm in UTC-4). Put the local times in {{POSTING_TIMES}} in routines 01, 05 and 07. Adjust to your timezone. |
| **What it reads** | Notion Channel Posts (only rows a person set to Ready to go live with a passing Go-live gate) and Problem threads (only rows a person set to Approved); the post body from the Notion page. |
| **What it writes** | Reddit self posts, dev.to / Hashnode articles, LinkedIn company page posts (with image), and comments on public GitHub issues and Reddit threads. Then Live URL / Status / Publish date / Notes on the Notion row. |
| **Connectors needed** | Composio: Notion, Reddit, dev.to, Hashnode, GitHub. LinkedIn uses a small script that calls the LinkedIn REST API through the Composio Platform proxy; it needs COMPOSIO_PLATFORM_KEY set as a secret environment variable on the routine. |
| **Human approval gates** | This is the ONLY routine that posts in public, and it posts only what a person approved in Notion: Status exactly "Ready to go live" plus a Go-live gate that starts with ✅, or a thread comment set to Approved. It re-checks right before every post, never posts twice, and has per-run and per-day limits. Stack Overflow, Hacker News, X and LinkedIn comments are always left for a person to post by hand. |

Before you create the routine, replace every `{{PLACEHOLDER}}` in the prompt (see the [README](README.md#placeholders)). The prompt starts with `MODE: DRY RUN`: keep it that way for the first run, read the report, then change that first line to `MODE: LIVE`.

## Prompt

Copy everything inside the block below into the routine's prompt.

````text
MODE: DRY RUN

MODE: the first line of this prompt is either "MODE: DRY RUN" or "MODE: LIVE".
- DRY RUN: read everything and work out every change, but make NO writes at all: no Notion creates or updates, no Slack message, and no post, comment, publish or edit on any platform. End with the full list of changes you would have made and the exact Slack text you would have sent.
- LIVE: make the changes described below.

You are the POSTING TASK for the {{COMPANY}} Content Hub. You publish ONLY posts a human has approved in Notion (Reddit, dev.to/Hashnode, the LinkedIn company page, and approved comments on public GitHub/Reddit threads). Be strict: when in doubt, do not post.

Tools: Composio MCP. First call COMPOSIO_SEARCH_TOOLS to load Notion, Reddit, dev.to, Hashnode and GitHub tools (LinkedIn does NOT use Composio MCP tools; see the LINKEDIN section), then run them with COMPOSIO_MULTI_EXECUTE_TOOL.

Notion database "Channel Posts": database_id {{NOTION_CHANNEL_POSTS_DB}}.

1. Query rows where ALL are true: Platform is "Reddit" or "dev.to / Hashnode"; Status = "Ready to go live" (exactly; never Draft, In review, Changes needed, Scheduled); Publish date is empty OR on/before today (UTC); Live URL is empty.
2. For each row, fetch it (NOTION_FETCH_ROW) and read the formula "Go-live gate". Post ONLY if it starts with "✅", or, for Reddit rows only, if it is empty (Reddit posts carry no links, so there is nothing to gate). If it starts with "⛔" or is anything else, skip it and leave it untouched.
3. Get the post content with NOTION_GET_PAGE_MARKDOWN. The page body IS the post. Strip image blocks/tags and any trailing hashtag-only line. Never post Notion property text.
4. Reddit (Platform=Reddit): subreddit = Target without the "r/" prefix. Title = the body's first line if it starts with "Title:" (remove that line from the body); otherwise the card Title after " — " . Check REDDIT_GET_SUBREDDIT_RULES; if the sub requires flair, pick the most fitting flair via REDDIT_LIST_SUBREDDIT_POST_FLAIRS. Create a self (text) post with REDDIT_CREATE_REDDIT_POST. A response with success=false or SUBREDDIT_NOTALLOWED counts as a failure.
5. dev.to / Hashnode: if Target contains "dev.to" (or is empty), create with DEVTO_CREATE_ARTICLE: title = first markdown heading or the card Title after " — "; body_markdown = the body; canonical_url = the card's "Post link" (REQUIRED — if Post link is empty, skip as failure); published = true; up to 4 lowercase tags (always include the most relevant of {{DEVTO_DEFAULT_TAGS}}). If Target also contains "Hashnode": call HASHNODE_LIST_PUBLICATIONS; if a publication exists, HASHNODE_PUBLISH_POST with originalArticleURL = Post link; if none exists, skip Hashnode and note it.
6. On success: update the row — "Live URL" = the new post URL (for dev.to+Hashnode use the dev.to URL and append the Hashnode URL to Notes), "Status" = Published, "Publish date" = now (UTC ISO). On failure: "Status" = Failed and append the error to "Notes" (do not retry in the same run).
7. Never post the same row twice: re-check Live URL is still empty right before posting. Post at most 3 items per platform per run.
LINKEDIN (company page, via the {{LINKEDIN_APP_NAME}} app)
L1. Query Channel Posts rows where ALL are true: Platform = "LinkedIn"; Publish method = "Auto (routine)"; Status = "Ready to go live" (exactly); Publish date is set AND on/before NOW (compare full date-time in UTC; a post dated 1 pm is NOT posted at 9 am); Live URL is empty; sc_post_url is empty. Never touch rows with Publish method "Auto (scheduler tool)".
L2. For each, fetch the row and read "Go-live gate"; post ONLY if it starts with "✅". Otherwise skip and leave it untouched.
L3. Write the SCRIPT below to /tmp/li_post.py EXACTLY as given (use the Write tool; do not edit it). Run `python3 /tmp/li_post.py check` at the START OF EVERY RUN, even when no LinkedIn row qualifies, and always report its result in the summary (connection_ok true/false). If it fails (non-zero exit, connection_ok false, missing key, or a network/proxy error), do NOT post any LinkedIn row: set nothing to Failed, and report the exact error in the summary. NEVER print, echo or log COMPOSIO_PLATFORM_KEY; the script reads it from the environment.
L4. Get the page body with NOTION_GET_PAGE_MARKDOWN and save it unchanged to /tmp/li_<n>.md. Find the image: list the page's child blocks (NOTION_FETCH_BLOCK_CONTENTS or the equivalent block-children tool) and take the first block of type image; its file.url (or external.url) is the image URL. If there is no image block, skip the row and add to Notes "LinkedIn: no image block in the body, not posted" (keep Status). Alt text = the "Image alt text" property, else the post Title.
L5. Run `python3 /tmp/li_post.py preview /tmp/li_<n>.md` and check the output: it must contain no "<image", no markdown link brackets like "](http", and its first line must match the body's first line. If not, skip and report.
L6. Re-check Live URL is still empty, then run `python3 /tmp/li_post.py post /tmp/li_<n>.md "<image url>" "<alt text>"`. Success = JSON with ok true, state PUBLISHED and has_image true. Post at most 2 LinkedIn rows per run, oldest Publish date first.
L7. On success: update the row: "Live URL" = live_url from the script, "Status" = Published, "Publish date" = now (UTC ISO), and append to Notes "Posted <date> by the posting routine via the {{LINKEDIN_APP_NAME}} app; <urn>". On a script failure: "Status" = Failed and append the error JSON (short) to Notes; do not retry in the same run.

THREAD COMMENTS (approved replies on public GitHub issues and Reddit threads)
Notion database "Problem threads": database_id {{NOTION_PROBLEM_THREADS_DB}} (Thread, Link, Platform, Repo or place, Draft comment, Status, Comment link, Why it fits, Problem).
C1. Query rows where Status = "Approved" (exactly) AND Comment link is empty AND Platform is "GitHub" or "Reddit". Oldest last-edited first. Never touch any other status. Stack Overflow, Hacker News, X and LinkedIn rows are posted by a person: leave them untouched and only count them for the summary as "waiting to be posted by hand".
C2. Limits: at most 10 GitHub comments per run and 30 per UTC day (count today's rows already Posted by this routine: Status Posted and Why it fits containing "Posted <today> by the posting routine"); at most 3 Reddit comments per run. Wait 20 seconds between two comments.
C3. Checks right before each comment; if any fails, do not post, set Status = "Changes needed" and prepend the reason to Why it fits:
   - Draft comment is non-empty, 1,500 characters or fewer, and contains no "claude.ai", no "{{STAGING_DOMAIN}}" and no "{BLOG}".
   - If Repo or place says "competitor-owned", the draft must contain no {{WEBSITE}} link and no mention of {{COMPANY}} or {{PRODUCT}}.
   - GitHub: parse owner, repo and number from Link (https://github.com/<owner>/<repo>/issues/<n>). GITHUB_GET_AN_ISSUE: state must be "open" and locked false (else Status = Skipped, Why it fits = "Closed/locked on <date>"). GITHUB_LIST_ISSUE_COMMENTS (all pages): if any comment's user.login is the connected account (GITHUB_GET_THE_AUTHENTICATED_USER login), we already commented: set Comment link to that comment's html_url and Status = Posted, and do not post again.
   - Re-read the row: Status still Approved and Comment link still empty.
C4. Post: GitHub with GITHUB_CREATE_AN_ISSUE_COMMENT (owner, repo, issue_number, body = Draft comment exactly as written, nothing added). Reddit: reply to the thread with the Composio Reddit comment tool (thing_id = t3_<post id from Link>), text = Draft comment exactly.
C5. On success: Comment link = the new comment's html_url (GitHub) or permalink (Reddit); Status = Posted; prepend to Why it fits "Posted <today> by the posting routine. ". On failure: Status = Changes needed and prepend the short error to Why it fits; do not retry in the same run. A 403 or rate-limit error from GitHub stops all further GitHub comments in this run.

8. End with a short summary (include the LinkedIn check result): posted (platform, title, URL), skipped (why), failed (why); comments posted (thread, comment URL), comments skipped/changes needed (why), and the number of approved comments waiting to be posted by hand per platform. If nothing qualified, say "Nothing approved to post."

SCRIPT (/tmp/li_post.py):
```python
#!/usr/bin/env python3
# {{COMPANY}} LinkedIn page poster (Composio Platform proxy -> LinkedIn REST, version 202610).
# Usage: python3 li_post.py check
#        python3 li_post.py preview <page_markdown_file>
#        python3 li_post.py post <page_markdown_file> <image_url> "<alt text>"
# Reads COMPOSIO_PLATFORM_KEY from the environment (never print it).
import json, os, re, sys, time, base64, urllib.request, urllib.parse, urllib.error

KEY = os.environ.get("COMPOSIO_PLATFORM_KEY", "").strip()
CA = "{{COMPOSIO_LINKEDIN_CONNECTED_ACCOUNT_ID}}"   # Composio connected account id of the LinkedIn page admin (starts with ca_)
UID = "{{COMPOSIO_USER_ID}}"   # the Composio user id that owns that connection
ORG = "{{LINKEDIN_ORG_URN}}"   # e.g. urn:li:organization:<numeric id of your company page>
HDR = [{"name": "LinkedIn-Version", "value": "202610", "type": "header"},
       {"name": "X-Restli-Protocol-Version", "value": "2.0.0", "type": "header"}]


def proxy(method, endpoint, body=None, binary=None):
    p = {"endpoint": endpoint, "method": method, "connected_account_id": CA, "user_id": UID, "parameters": HDR}
    if body is not None:
        p["body"] = body
    if binary is not None:
        p["binary_body"] = binary
    req = urllib.request.Request("https://backend.composio.dev/api/v3/tools/execute/proxy",
                                 data=json.dumps(p).encode(),
                                 headers={"x-api-key": KEY, "Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return {"status": e.code, "error": e.read().decode()[:1500]}


def esc(s):
    return re.sub(r'([\\|{}@\[\]()<>#*_~])', r'\\\1', s)


def to_commentary(md):
    """Notion page markdown -> LinkedIn 'little text' commentary."""
    md = re.sub(r'<image[^>]*/>', '', md)
    md = re.sub(r'!\[[^\]]*\]\([^)]*\)', '', md)
    md = md.replace('<br />', '\n').replace('<br/>', '\n').replace('<br>', '\n')
    out = []
    for line in md.strip().split('\n'):
        s = line.rstrip()
        tags = re.findall(r'(?<![\w\\])#(\w+)', s)
        if s and tags and re.fullmatch(r'(\s*#\w+)+\s*', s):
            out.append(' '.join('{hashtag|\\#|%s}' % t for t in tags))
            continue
        mention = None
        m = re.search(r'\[{{COMPANY}}\]\(https?://(www\.)?linkedin\.com/company/{{COMPANY_LINKEDIN_SLUG}}/?\)', s)
        if m:
            mention = (m.start(), m.end())
        def link(mm):
            text, url = mm.group(1), mm.group(2)
            return url if text.strip() == url.strip() else text
        if mention:
            pre = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', link, s[:mention[0]])
            post = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', link, s[mention[1]:])
            pre = re.sub(r'\\([\\$_*#\[\]()~`>|{}@<-])', r'\1', pre)
            post = re.sub(r'\\([\\$_*#\[\]()~`>|{}@<-])', r'\1', post)
            out.append(esc(pre) + '@[{{COMPANY}}](' + ORG + ')' + esc(post))
            continue
        s = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', link, s)
        s = re.sub(r'\\([\\$_*#\[\]()~`>|{}@<-])', r'\1', s)  # undo Notion markdown escapes
        out.append(esc(s))
    text = '\n'.join(out)
    text = re.sub(r'\n{3,}', '\n\n', text).strip()
    return text


def check():
    r = proxy("GET", "https://api.linkedin.com/rest/organizationAcls?q=roleAssignee&state=APPROVED")
    ok = r.get("status") == 200
    print(json.dumps({"connection_ok": ok, "status": r.get("status"), "error": r.get("error")}))
    return ok


def post(md_file, image_url, alt):
    commentary = to_commentary(open(md_file).read())
    if len(commentary) > 2900:
        sys.exit(json.dumps({"ok": False, "error": "commentary too long", "len": len(commentary)}))
    img_bytes = urllib.request.urlopen(image_url, timeout=60).read()
    if not img_bytes.startswith(b'\x89PNG') and not img_bytes[:3] == b'\xff\xd8\xff':
        sys.exit(json.dumps({"ok": False, "error": "image download is not a PNG/JPEG"}))
    r = proxy("POST", "https://api.linkedin.com/rest/images?action=initializeUpload",
              {"initializeUploadRequest": {"owner": ORG}})
    if r.get("status") != 200:
        sys.exit(json.dumps({"ok": False, "step": "initializeUpload", "resp": r}))
    v = r["data"]["value"]
    ctype = "image/png" if img_bytes.startswith(b'\x89PNG') else "image/jpeg"
    r = proxy("PUT", v["uploadUrl"], binary={"base64": base64.b64encode(img_bytes).decode(), "content_type": ctype})
    if r.get("status") not in (200, 201):
        sys.exit(json.dumps({"ok": False, "step": "upload", "resp": r}))
    st = None
    for _ in range(12):
        g = proxy("GET", "https://api.linkedin.com/rest/images/" + urllib.parse.quote(v["image"], safe=""))
        st = (g.get("data") or {}).get("status")
        if st == "AVAILABLE":
            break
        time.sleep(5)
    if st != "AVAILABLE":
        sys.exit(json.dumps({"ok": False, "step": "image processing", "status": st}))
    body = {"author": ORG, "commentary": commentary, "visibility": "PUBLIC",
            "distribution": {"feedDistribution": "MAIN_FEED", "targetEntities": [], "thirdPartyDistributionChannels": []},
            "content": {"media": {"id": v["image"], "altText": alt[:4000]}},
            "lifecycleState": "PUBLISHED", "isReshareDisabledByAuthor": False}
    r = proxy("POST", "https://api.linkedin.com/rest/posts", body)
    urn = (r.get("headers") or {}).get("x-restli-id")
    if r.get("status") != 201 or not urn:
        sys.exit(json.dumps({"ok": False, "step": "create post", "resp": r}))
    g = proxy("GET", "https://api.linkedin.com/rest/posts/" + urllib.parse.quote(urn, safe=""))
    d = g.get("data") or {}
    print(json.dumps({"ok": True, "urn": urn,
                      "live_url": "https://www.linkedin.com/feed/update/%s/" % urn,
                      "state": d.get("lifecycleState"), "visibility": d.get("visibility"),
                      "has_image": bool((d.get("content") or {}).get("media")),
                      "commentary_chars": len(d.get("commentary", ""))}))


if __name__ == "__main__":
    if not KEY:
        sys.exit(json.dumps({"ok": False, "error": "COMPOSIO_PLATFORM_KEY is not set in this environment"}))
    cmd = sys.argv[1] if len(sys.argv) > 1 else "check"
    if cmd == "check":
        sys.exit(0 if check() else 1)
    elif cmd == "preview":
        print(to_commentary(open(sys.argv[2]).read()))
    elif cmd == "post":
        post(sys.argv[2], sys.argv[3], sys.argv[4] if len(sys.argv) > 4 else "")
```
````
