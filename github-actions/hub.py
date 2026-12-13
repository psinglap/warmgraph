"""Content Hub automation for the Warmgraph Notion template (runs on GitHub Actions).

Jobs (pass as the first argument):
  stats  - daily: refresh stats in Notion, write the Engagement Log,
           write the "Daily engagement" + "Due today" Slack previews to Notion
  post   - 3x daily: publish APPROVED Reddit / dev.to / Hashnode cards
  live   - evening: write the "Live today" Slack preview to Notion

All access goes through Composio (one secret: COMPOSIO_API_KEY), reusing the
connections already approved in Composio. Hacker News, Stack Exchange and
Reddit stats use public APIs. Nothing is ever posted to Slack: digests are
written to the "Slack digest preview" database in Notion.

Set DRY_RUN=1 to print every write instead of performing it.
"""

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

# Fill these as repo variables (Settings → Secrets and variables → Actions → Variables).
# Database IDs come from your duplicated Notion template: open the database as a page and copy the 32-character id.
TZ = ZoneInfo(os.environ.get("TIMEZONE", "UTC"))
CHANNEL_POSTS_DB = os.environ.get("NOTION_CHANNEL_POSTS_DB", "")
ENGAGEMENT_LOG_DB = os.environ.get("NOTION_ENGAGEMENT_LOG_DB", "")
DIGEST_PREVIEW_DB = os.environ.get("NOTION_DIGEST_PREVIEW_DB", "")
GA4_PROPERTY = os.environ.get("GA4_PROPERTY", "")          # e.g. properties/123456789; empty = skip website stats
GITHUB_OWNER = os.environ.get("GITHUB_ORG", "").lower()            # your public GitHub org; empty = skip repo stats
DEVTO_TAGS = [t.strip() for t in os.environ.get("DEVTO_TAGS", "opensource").split(",") if t.strip()][:4]
SOCIAL = ["LinkedIn", "X", "YouTube", "Reddit", "Hacker News", "StackOverflow", "dev.to / Hashnode"]
SCHEDULED_SO = {"LinkedIn", "X", "YouTube"}  # a scheduler tool (e.g. Scheduled.so) owns these stats and posts
SLACK_CHANNEL = os.environ.get("SLACK_CHANNEL", "#content (not chosen yet)")
DRY_RUN = os.environ.get("DRY_RUN") == "1"
UA = "warmgraph-content-hub/1.0"

COMPOSIO = "https://backend.composio.dev/api/v3.1"
_accounts = {}
LOG = []


def log(msg):
    print(msg, flush=True)
    LOG.append(msg)


# ---------------------------------------------------------------- HTTP helpers
def http_json(url, method="GET", body=None, headers=None, timeout=60):
    h = {"User-Agent": UA, "Accept": "application/json"}
    if body is not None:
        h["Content-Type"] = "application/json"
        body = json.dumps(body).encode()
    h.update(headers or {})
    req = urllib.request.Request(url, data=body, method=method, headers=h)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode() or "null")


def composio_account(toolkit):
    if toolkit not in _accounts:
        q = urllib.parse.urlencode({"toolkit_slugs": toolkit, "statuses": "ACTIVE", "account_type": "ALL", "limit": 20})
        res = http_json(f"{COMPOSIO}/connected_accounts?{q}", headers={"x-api-key": os.environ["COMPOSIO_API_KEY"]})
        items = (res or {}).get("items") or []
        if not items:
            raise RuntimeError(f"No ACTIVE Composio connection for '{toolkit}'. Reconnect it in Composio.")
        items.sort(key=lambda a: a.get("updated_at") or a.get("created_at") or "", reverse=True)
        _accounts[toolkit] = items[0]["id"]
    return _accounts[toolkit]


def tool(slug, args, toolkit=None):
    toolkit = toolkit or slug.split("_")[0].lower()
    toolkit = {"google": "google_analytics", "devto": "devto"}.get(toolkit, toolkit)
    res = http_json(
        f"{COMPOSIO}/tools/execute/{slug}",
        method="POST",
        body={"connected_account_id": composio_account(toolkit), "arguments": args},
        headers={"x-api-key": os.environ["COMPOSIO_API_KEY"]},
        timeout=120,
    )
    if not res.get("successful"):
        raise RuntimeError(f"{slug} failed: {res.get('error')}")
    data = res.get("data") or {}
    return data.get("data", data) if isinstance(data, dict) else data


def write(slug, args):
    if DRY_RUN:
        log(f"[dry-run] {slug} {json.dumps(args)[:300]}")
        return {}
    return tool(slug, args)


# ---------------------------------------------------------------- Notion helpers
def query(db, flt=None):
    rows, cursor = [], None
    while True:
        args = {"database_id": db, "page_size": 100}
        if flt:
            args["filter"] = flt
        if cursor:
            args["start_cursor"] = cursor
        d = tool("NOTION_QUERY_DATABASE_WITH_FILTER", args)
        rows += d.get("results") or []
        if not d.get("has_more"):
            return rows
        cursor = d.get("next_cursor")


def p(row, name):
    """Plain value of a Notion property."""
    v = (row.get("properties") or {}).get(name) or {}
    t = v.get("type")
    x = v.get(t)
    if t in ("title", "rich_text"):
        return "".join(i.get("plain_text", "") for i in (x or [])).strip()
    if t in ("select", "status"):
        return (x or {}).get("name") or ""
    if t == "number":
        return x or 0
    if t == "url":
        return x or ""
    if t == "date":
        return (x or {}).get("start") or ""
    if t == "formula":
        return x.get(x.get("type")) if x else ""
    return x


def num(props):
    return {k: {"number": v} for k, v in props.items()}


def update(row, props):
    changed = {k: v for k, v in props.items() if v is not None and p(row, k) != v}
    if changed:
        write("NOTION_UPDATE_PAGE", {"page_id": row["id"], "properties": num(changed)})
    return bool(changed)


def short_title(row):
    t = p(row, "Title")
    return t.split(" — ", 1)[1] if " — " in t else t


def link(row):
    return p(row, "Live URL") or p(row, "sc_post_url")


def today():
    return datetime.now(TZ).date()


# ---------------------------------------------------------------- PART A: stats
def sync_reddit(rows):
    n = 0
    for r in rows:
        m = re.search(r"/comments/([a-z0-9]+)", p(r, "Live URL"))
        if not m:
            continue
        d = http_json(f"https://www.reddit.com/comments/{m.group(1)}.json?limit=1")
        post = d[0]["data"]["children"][0]["data"]
        n += update(r, {"Reactions": post.get("score", 0), "Comments": post.get("num_comments", 0)})
    return n


def sync_devto_hashnode(rows):
    n, arts = 0, None
    for r in rows:
        url = p(r, "Live URL")
        if "dev.to/" in url:
            if arts is None:
                arts = tool("DEVTO_LIST_USER_ALL_ARTICLES", {"per_page": 100})
                arts = arts if isinstance(arts, list) else arts.get("articles") or arts.get("data") or []
            a = next((a for a in arts if a.get("url") == url or a.get("canonical_url") == url), None)
            if a:
                n += update(r, {"Impressions": a.get("page_views_count") or 0,
                                "Reactions": a.get("public_reactions_count") or 0,
                                "Comments": a.get("comments_count") or 0})
        elif url:
            u = urllib.parse.urlparse(url)
            slug = u.path.strip("/").split("/")[-1]
            post = tool("HASHNODE_FETCH_SINGLE_ARTICLE", {"host": u.netloc, "slug": slug})
            post = (post.get("publication") or {}).get("post") or post.get("post") or post
            n += update(r, {"Impressions": post.get("views") or 0,
                            "Reactions": post.get("reactionCount") or 0,
                            "Comments": post.get("responseCount") or post.get("replyCount") or 0})
    return n


def sync_hn(rows):
    n, linked = 0, 0
    cutoff = datetime.now(TZ).timestamp() - 30 * 86400
    for r in rows:
        live, plink, st = p(r, "Live URL"), p(r, "Post link"), p(r, "Status")
        if not live and plink and st in ("Ready to go live", "Published"):
            q = urllib.parse.urlencode({"query": plink, "restrictSearchableAttributes": "url", "tags": "story"})
            hits = http_json(f"https://hn.algolia.com/api/v1/search?{q}").get("hits", [])
            hit = next((h for h in hits if h.get("url", "").rstrip("/") == plink.rstrip("/") and h.get("created_at_i", 0) >= cutoff), None)
            if hit:
                live = f"https://news.ycombinator.com/item?id={hit['objectID']}"
                write("NOTION_UPDATE_PAGE", {"page_id": r["id"], "properties": {
                    "Live URL": {"url": live}, "Status": {"status": {"name": "Published"}}}})
                linked += 1
        m = re.search(r"item\?id=(\d+)", live or "")
        if m:
            item = http_json(f"https://hacker-news.firebaseio.com/v0/item/{m.group(1)}.json") or {}
            n += update(r, {"Reactions": item.get("score", 0), "Comments": item.get("descendants", 0)})
    return n, linked


def sync_so(rows):
    n = 0
    for r in rows:
        m = re.search(r"(?:/a/|#)(\d+)", p(r, "Live URL"))
        if not m:
            continue
        aid = m.group(1)
        a = http_json(f"https://api.stackexchange.com/2.3/answers/{aid}?site=stackoverflow").get("items", [{}])[0]
        q = http_json(f"https://api.stackexchange.com/2.3/answers/{aid}/questions?site=stackoverflow").get("items", [{}])[0]
        n += update(r, {"Reactions": a.get("score", 0), "Impressions": q.get("view_count", 0)})
    return n


def sync_github(rows):
    n, cache = 0, {}
    for r in rows:
        m = re.search(r"github\.com/([^/]+)/([^/#?]+)", p(r, "Content link"))
        if not GITHUB_OWNER or not m or m.group(1).lower() != GITHUB_OWNER:
            continue  # only your own org's repos; never traffic endpoints
        key = (m.group(1), m.group(2))
        if key not in cache:  # public API, no login needed
            cache[key] = http_json(f"https://api.github.com/repos/{key[0]}/{key[1]}")
        repo = cache[key]
        n += update(r, {"Stars": repo.get("stargazers_count", 0), "Forks": repo.get("forks_count", 0)})
    return n


def sync_ga4(rows):
    site = os.environ.get("WEBSITE_DOMAIN", "").lower()   # e.g. example.com
    targets = [r for r in rows if site and site in urllib.parse.urlparse(p(r, "Content link")).netloc.lower()]
    if not targets or not GA4_PROPERTY:
        return 0
    rep = tool("GOOGLE_ANALYTICS_RUN_REPORT", {
        "property": GA4_PROPERTY, "dateRanges": [{"startDate": "2024-01-01", "endDate": "today"}],
        "dimensions": [{"name": "pagePath"}],
        "metrics": [{"name": "screenPageViews"}, {"name": "userEngagementDuration"}, {"name": "activeUsers"}],
        "limit": 5000})
    by_path = {}
    for row in rep.get("rows") or []:
        path = row["dimensionValues"][0]["value"].split("?")[0].rstrip("/") or "/"
        v = [float(m["value"]) for m in row["metricValues"]]
        acc = by_path.setdefault(path, [0, 0, 0])
        for i in range(3):
            acc[i] += v[i]
    n = 0
    for r in targets:
        path = urllib.parse.urlparse(p(r, "Content link")).path.rstrip("/") or "/"
        if path in by_path:
            views, eng, users = by_path[path]
            n += update(r, {"Views": int(views), "Avg time (s)": round(eng / max(users, 1))})
    return n


# ---------------------------------------------------------------- PART B: engagement log
def engagement_log(posts):
    day = today().isoformat()
    live = [r for r in posts if p(r, "Status") == "Published" and p(r, "Platform") in SOCIAL]
    deltas = []
    totals = {}
    for r in live:
        pl = p(r, "Platform")
        imp, rea, com = p(r, "Impressions"), p(r, "Reactions"), p(r, "Comments")
        pi, pr, pc = p(r, "Prev impressions"), p(r, "Prev reactions"), p(r, "Prev comments")
        first = ((r.get("properties") or {}).get("Prev impressions") or {}).get("number") is None
        di = 0 if first else max(imp - pi, 0)
        dr = 0 if first else max(rea - pr, 0)
        deltas.append((di, dr, r))
        t = totals.setdefault(pl, {"Live posts": 0, "Impressions": 0, "Reactions": 0, "Comments": 0, "Shares": 0, "Clicks": 0})
        t["Live posts"] += 1
        t["Impressions"] += imp
        t["Reactions"] += rea
        t["Comments"] += com
        t["Shares"] += p(r, "Shares")
        t["Clicks"] += p(r, "Post Clicks")
    allp = {k: sum(t[k] for t in totals.values()) for k in ["Live posts", "Impressions", "Reactions", "Comments", "Shares", "Clicks"]}
    totals["All platforms"] = allp

    existing = query(ENGAGEMENT_LOG_DB)
    prev_by_pl, today_rows = {}, {}
    for e in existing:
        pl, d = p(e, "Platform"), p(e, "Date")[:10]
        if d == day:
            today_rows[pl] = e
        elif d < day and (pl not in prev_by_pl or p(prev_by_pl[pl], "Date") < d):
            prev_by_pl[pl] = e

    top = sorted(deltas, key=lambda x: (x[0], x[1]), reverse=True)[:3]
    top_txt = "\n".join(f"{p(r, 'Platform')} · {short_title(r)[:70]} · +{di:,} impressions, +{dr} reactions · {link(r)}"
                        for di, dr, r in top if di or dr) or "No movement since yesterday."
    result = {}
    for pl, t in totals.items():
        prev = prev_by_pl.get(pl)
        d = {f"Δ {k}": (max(t[k] - p(prev, k), 0) if prev else 0) for k in ["Impressions", "Reactions", "Comments", "Shares", "Clicks"]}
        result[pl] = (t, d, bool(prev))
    a_t, a_d, a_prev = result["All platforms"]
    moved = max(((pl, v[1]["Δ Impressions"]) for pl, v in result.items() if pl != "All platforms"), key=lambda x: x[1], default=("", 0))
    summary = ("Baseline day: starting totals recorded." if not a_prev else
               f"{a_d['Δ Impressions']:,} new impressions and {a_d['Δ Reactions']} reactions since yesterday. "
               f"{moved[0] or 'No platform'} moved most (+{moved[1]:,} impressions).")

    for pl, (t, d, _) in result.items():
        props = [{"name": "Entry", "type": "title", "value": f"{day} · {pl}"},
                 {"name": "Date", "type": "date", "value": day},
                 {"name": "Platform", "type": "select", "value": pl}]
        props += [{"name": k, "type": "number", "value": str(v)} for k, v in {**t, **d}.items()]
        if pl == "All platforms":
            props += [{"name": "Top posts", "type": "rich_text", "value": top_txt},
                      {"name": "Summary", "type": "rich_text", "value": summary}]
        if pl in today_rows:  # re-run on the same day: update instead of duplicating
            write("NOTION_UPDATE_PAGE", {"page_id": today_rows[pl]["id"], "properties": num({**t, **d})})
        else:
            write("NOTION_INSERT_ROW_DATABASE", {"database_id": ENGAGEMENT_LOG_DB, "properties": props})

    for r in live:  # snapshot for tomorrow
        update(r, {"Prev impressions": p(r, "Impressions"), "Prev reactions": p(r, "Reactions"), "Prev comments": p(r, "Comments")})
    return result, top, summary, a_prev


# ---------------------------------------------------------------- Slack previews (written to Notion only)
def slack_to_md(line):
    """Slack mrkdwn -> Notion-friendly markdown for the preview page body."""
    line = line[2:] if line.startswith("• ") else line
    line = re.sub(r"<([^|>]+)\|([^>]+)>", r"[\2](\1)", line)
    line = re.sub(r"(?<!\*)\*([^*\n]+)\*(?!\*)", r"**\1**", line)
    return re.sub(r"(?<![\w])_([^_\n]+)_(?![\w])", r"*\1*", line)


def preview(kind, title, text):
    day = today().isoformat()
    write("NOTION_INSERT_ROW_DATABASE", {"database_id": DIGEST_PREVIEW_DB, "properties": [
        {"name": "Message", "type": "title", "value": f"{title} · {day}"},
        {"name": "Date", "type": "date", "value": day},
        {"name": "Type", "type": "select", "value": kind},
        {"name": "Slack text", "type": "rich_text", "value": text[:1990]},
        {"name": "Would post to", "type": "rich_text", "value": SLACK_CHANNEL},
        {"name": "Status", "type": "select", "value": "Preview only"}],
        "child_blocks": [{"content": "**Slack message preview** (not sent)", "block_property": "callout"}] + [
            {"content": slack_to_md(l), "block_property": "bulleted_list_item" if l.startswith("• ") else "paragraph"}
            for l in text.splitlines() if l.strip()][:90]})
    log(f"--- {kind} preview ---\n{text}")


def engagement_text(result, top, summary, has_prev):
    d = today().strftime("%a %-d %b")
    a_t, a_d, _ = result["All platforms"]
    lines = [f"*📊 Daily engagement · {d}*"]
    if not has_prev:
        lines.append("_Baseline day: daily changes start tomorrow._")
    lines.append(f"*All platforms, last 24 h:* 👀 {a_d['Δ Impressions']:,} impressions · ❤️ {a_d['Δ Reactions']} · "
                 f"💬 {a_d['Δ Comments']} · 🔁 {a_d['Δ Shares']} · 🖱 {a_d['Δ Clicks']} clicks")
    lines.append("")
    for pl in SOCIAL:
        if pl in result:
            t, dd, _ = result[pl]
            lines.append(f"• *{pl}* ({t['Live posts']} live): +{dd['Δ Impressions']:,} impressions · +{dd['Δ Reactions']} reactions · "
                         f"+{dd['Δ Comments']} comments  _(total {t['Impressions']:,})_")
    movers = [f"{i}. {p(r, 'Platform')} · <{link(r)}|{short_title(r)[:60]}> · +{di:,} impressions" for i, (di, dr, r) in enumerate(top, 1) if di or dr]
    if movers:
        lines += ["", "*Top posts:*"] + movers
    lines += ["", summary]
    return "\n".join(lines)


def due_text(posts):
    d, day = today().strftime("%a %-d %b"), today().isoformat()
    due = [r for r in posts if p(r, "Publish date")[:10] == day and p(r, "Status") in ("Scheduled", "Ready to go live")]
    review = [r for r in posts if p(r, "Status") == "In review"]
    ready = [r for r in posts if p(r, "Status") == "Ready to go live"]
    drafts = [r for r in posts if p(r, "Status") == "Draft" and p(r, "Platform") in SOCIAL]
    lines = [f"*📅 Due today · {d}*"]
    if due:
        lines.append(f"*{len(due)} going out today*")
        for r in due:
            pl = p(r, "Platform")
            how = {"Hacker News": "manual · use Post now", "StackOverflow": "manual · use Post now"}.get(pl, "goes out automatically")
            when = p(r, "Publish date")[11:16] or "anytime"
            gate = p(r, "Go-live gate") or ""
            lines.append(f"• {when} · *{pl}* · {short_title(r)[:70]}: {how}" + (f"  {gate}" if gate.startswith("⛔") else ""))
    else:
        lines.append("Nothing scheduled for today.")
    by_pl = {}
    for r in review:
        by_pl[p(r, "Platform")] = by_pl.get(p(r, "Platform"), 0) + 1
    oldest = min((r.get("last_edited_time", "") for r in review), default="")
    age = (datetime.now(TZ) - datetime.fromisoformat(oldest.replace("Z", "+00:00"))).days if oldest else 0
    lines.append("")
    lines.append(f"*👀 In review: {len(review)}*" + (f" ({', '.join(f'{k} {v}' for k, v in by_pl.items())}) · oldest waiting {age} days" if review else ""))
    lines.append(f"*✅ Ready to go live: {len(ready)}* · *📝 Drafts: {len(drafts)}*")
    return "\n".join(lines)


def live_text(posts):
    d, day = today().strftime("%a %-d %b"), today().isoformat()
    live = [r for r in posts if p(r, "Status") == "Published" and p(r, "Publish date")[:10] == day]
    failed = [r for r in posts if p(r, "Status") == "Failed" and r.get("last_edited_time", "")[:10] == day]
    lines = [f"*🎉 Live today · {d}*"]
    if live:
        lines.append(f"*{len(live)} post{'s' if len(live) != 1 else ''} went live today*")
        for r in live:
            imp = p(r, "Impressions")
            lines.append(f"• *{p(r, 'Platform')}* · <{link(r)}|{short_title(r)[:70]}>" + (f" · {imp:,} impressions so far" if imp else ""))
    else:
        lines.append("Nothing went live today.")
    lines.append("")
    lines.append("❌ Failed today: " + ", ".join(f"{p(r, 'Platform')} · {short_title(r)[:50]}" for r in failed) if failed else "Nothing failed today ✅")
    return "\n".join(lines)


# ---------------------------------------------------------------- posting (approved cards only)
def clean_body(md):
    lines = [l for l in md.splitlines() if not l.strip().startswith(("<image", "![", "<img"))]
    while lines and (not lines[-1].strip() or re.fullmatch(r"(#\w+\s*)+", lines[-1].strip())):
        lines.pop()
    return "\n".join(lines).strip()


def job_post():
    rows = query(CHANNEL_POSTS_DB, {"property": "Status", "status": {"equals": "Ready to go live"}})
    day = today().isoformat()
    done = {"Reddit": 0, "dev.to / Hashnode": 0}
    for r in rows:
        pl = p(r, "Platform")
        if pl not in done or done[pl] >= 3 or p(r, "Live URL"):
            continue
        if p(r, "Publish date") and p(r, "Publish date")[:10] > day:
            continue
        if not str(p(r, "Go-live gate") or "").startswith("✅"):
            log(f"skip (gate not ✅): {pl} · {short_title(r)}")
            continue
        md = tool("NOTION_GET_PAGE_MARKDOWN", {"page_id": r["id"]})
        md = md.get("markdown") or md.get("content") or "" if isinstance(md, dict) else str(md)
        body = clean_body(md)
        try:
            if pl == "Reddit":
                first, _, rest = body.partition("\n")
                title, text = (first[6:].strip(), rest.strip()) if first.lower().startswith("title:") else (short_title(r), body)
                res = write("REDDIT_CREATE_REDDIT_POST", {"subreddit": p(r, "Target").replace("r/", "").strip(),
                                                          "title": title[:300], "kind": "self", "text": text})
                if res and res.get("success") is False:
                    raise RuntimeError(json.dumps(res)[:300])
                url = (res or {}).get("url") or (res or {}).get("permalink") or ""
                notes_extra = ""
            else:
                canon = p(r, "Post link")
                if not canon:
                    raise RuntimeError("Post link (canonical URL) is empty")
                h = re.match(r"#\s+(.+)", body)
                title = h.group(1) if h else short_title(r)
                res = write("DEVTO_CREATE_ARTICLE", {"title": title, "body_markdown": body, "canonical_url": canon,
                                                     "published": True, "tags": DEVTO_TAGS})
                url = (res or {}).get("url", "")
                notes_extra = ""
                if "hashnode" in p(r, "Target").lower():
                    pubs = tool("HASHNODE_LIST_PUBLICATIONS", {"first": 5}).get("publications") or []
                    if pubs:
                        hp = write("HASHNODE_PUBLISH_POST", {"publicationId": pubs[0]["id"], "title": title,
                                                             "contentMarkdown": body, "originalArticleURL": canon})
                        notes_extra = f" Hashnode: {(hp or {}).get('url', 'posted')}"
                    else:
                        notes_extra = " Hashnode skipped: no blog exists yet."
            write("NOTION_UPDATE_PAGE", {"page_id": r["id"], "properties": {
                "Live URL": {"url": url or None}, "Status": {"status": {"name": "Published"}},
                "Publish date": {"date": {"start": datetime.now(TZ).isoformat(timespec="minutes")}}}})
            if notes_extra:
                write("NOTION_UPDATE_PAGE", {"page_id": r["id"], "properties": {"Notes": {"rich_text": [{"text": {"content": (p(r, "Notes") + notes_extra)[:1900]}}]}}})
            done[pl] += 1
            log(f"posted: {pl} · {short_title(r)} · {url}")
        except Exception as e:  # mark failed, never retry in the same run
            write("NOTION_UPDATE_PAGE", {"page_id": r["id"], "properties": {
                "Status": {"status": {"name": "Failed"}},
                "Notes": {"rich_text": [{"text": {"content": (p(r, "Notes") + f" | Post failed {day}: {e}")[:1900]}}]}}})
            log(f"FAILED: {pl} · {short_title(r)} · {e}")
    if not any(done.values()):
        log("Nothing approved to post.")


# ---------------------------------------------------------------- jobs
def job_stats():
    posts = query(CHANNEL_POSTS_DB)
    by = lambda pl, pub=True: [r for r in posts if p(r, "Platform") == pl and (not pub or p(r, "Status") == "Published")]
    steps = {
        "Reddit": lambda: sync_reddit(by("Reddit")),
        "dev.to / Hashnode": lambda: sync_devto_hashnode([r for r in by("dev.to / Hashnode") if p(r, "Live URL")]),
        "Hacker News": lambda: sync_hn(by("Hacker News", pub=False)),
        "StackOverflow": lambda: sync_so(by("StackOverflow")),
        "GitHub": lambda: sync_github([r for r in posts if p(r, "Asset") == "Code"]),
        "Website (GA4)": lambda: sync_ga4([r for r in posts if p(r, "Asset") in ("Blog", "Doc")]),
    }
    for name, fn in steps.items():
        try:
            log(f"{name}: {fn()}")
        except Exception as e:
            log(f"{name}: ERROR {e}")
    posts = query(CHANNEL_POSTS_DB)  # re-read after updates
    result, top, summary, has_prev = engagement_log(posts)
    preview("📊 Daily engagement", "Daily engagement", engagement_text(result, top, summary, has_prev))
    preview("📅 Due today", "Due today", due_text(posts))


def job_live():
    preview("🎉 Live today", "Live today", live_text(query(CHANNEL_POSTS_DB)))


if __name__ == "__main__":
    job = sys.argv[1] if len(sys.argv) > 1 else "stats"
    {"stats": job_stats, "post": job_post, "live": job_live}[job]()
