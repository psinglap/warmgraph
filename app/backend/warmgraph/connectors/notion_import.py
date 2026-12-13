"""Import from Notion databases (read-only on Notion).

The user pastes one or more database links, picks what each one holds and maps its columns to Warmgraph fields:
  tags    -> signals.tags + tag_phrases / tag_excludes / tag_platforms
  signals -> signals.signals + signal_tags + engage.messages (draft reply)
  posts   -> content.posts + analytics.post_metrics_daily (today's snapshot)
  assets  -> company.assets

Select values are read by meaning ("High", "🔴 High", "high priority" all mean high), so no workspace's own labels or
emoji are assumed. Entry points: `inspect(token, url)` lists a database's columns and a suggested mapping;
`fetch_bundle(token, sources)` reads the rows; `import_bundle(ws, bundle)` writes them.
"""

from __future__ import annotations

import re
from datetime import date
from typing import Any
from uuid import UUID

import httpx

from ..db import scalar, tenant

NOTION = "https://api.notion.com/v1"
KINDS = ("tags", "signals", "posts", "assets")

# field -> (label, column names it is usually called; first match wins, case-insensitive)
FIELDS: dict[str, dict[str, tuple[str, list[str]]]] = {
    "tags": {
        "name": ("Tag name", ["tag", "name", "title"]),
        "group": ("Group", ["group", "type", "kind"]),
        "priority": ("Priority", ["priority"]),
        "honest_only": ("Honest only (checkbox)", ["honest-only", "honest only", "honest"]),
        "active": ("Active (checkbox)", ["active", "enabled", "on"]),
        "phrases": ("Phrases (comma separated)", ["phrases", "keywords", "terms", "search terms"]),
        "exclude": ("Exclude words", ["exclude", "excludes", "negative", "negative keywords"]),
        "platforms": ("Platforms", ["platforms", "platform", "channels"]),
    },
    "signals": {
        "title": ("Title", ["signal", "title", "name"]),
        "link": ("Link", ["link", "url", "post url"]),
        "platform": ("Platform", ["platform", "channel", "source"]),
        "author": ("Author", ["author", "who", "by"]),
        "followers": ("Author followers", ["followers"]),
        "engagement": ("Engagement", ["engagement", "traction"]),
        "posted": ("Posted date", ["posted", "posted at", "date"]),
        "found": ("Found date", ["found", "found at", "created"]),
        "tags": ("Tags", ["tags", "tag", "topics"]),
        "relevance": ("Relevance", ["relevance", "fit", "priority"]),
        "why": ("Why it matters", ["why", "why it matters", "reason"]),
        "action": ("Suggested action", ["suggested action", "action"]),
        "draft": ("Draft reply", ["draft reply", "draft", "reply"]),
        "status": ("Status", ["status", "state"]),
        "engaged_on": ("Engaged on", ["engaged on", "replied on"]),
    },
    "posts": {
        "title": ("Title", ["title", "name", "post"]),
        "platform": ("Platform", ["platform", "channel"]),
        "asset": ("Asset type", ["asset", "asset type", "type"]),
        "status": ("Status", ["status", "state", "stage"]),
        "live_url": ("Live URL", ["live url", "published url", "url"]),
        "post_link": ("Link in the post", ["post link", "content link", "link"]),
        "target": ("Target", ["target", "audience"]),
        "publish_date": ("Publish date", ["publish date", "published", "date"]),
        "due_date": ("Due date", ["due date", "due"]),
        "notes": ("Notes", ["notes", "comments notes"]),
        "impressions": ("Impressions", ["impressions"]),
        "reactions": ("Reactions", ["reactions", "likes"]),
        "comments": ("Comments", ["comments"]),
        "shares": ("Shares", ["shares", "reposts"]),
        "clicks": ("Clicks", ["post clicks", "clicks"]),
        "views": ("Views", ["views"]),
        "stars": ("Stars", ["stars"]),
        "forks": ("Forks", ["forks"]),
    },
    "assets": {
        "title": ("Title", ["title", "name", "page"]),
        "url": ("URL", ["url", "link"]),
        "kind": ("Kind", ["kind", "type"]),
        "live": ("Live (checkbox)", ["live", "is live", "published"]),
    },
}
TITLE_FIELD = {"tags": "name", "signals": "title", "posts": "title", "assets": "title"}


def db_id(url_or_id: str) -> str:
    """A Notion database link or id -> 32-char id."""
    s = (url_or_id or "").strip().split("?")[0].split("#")[0].rstrip("/")
    m = re.findall(r"[0-9a-fA-F]{32}", s.replace("-", ""))
    if not m:
        raise ValueError("That doesn't look like a Notion database link.")
    return m[-1].lower()


def _plain(prop: dict | None) -> Any:
    if not prop:
        return None
    t = prop.get("type")
    v = prop.get(t)
    if t in ("title", "rich_text"):
        return "".join(x.get("plain_text", "") for x in v or []).strip()
    if t in ("select", "status"):
        return (v or {}).get("name")
    if t == "multi_select":
        return [o["name"] for o in v or []]
    if t == "date":
        return (v or {}).get("start")
    if t == "relation":
        return [r["id"] for r in v or []]
    if t == "formula":
        return (v or {}).get((v or {}).get("type"))
    if t == "rollup":
        return (v or {}).get((v or {}).get("type"))
    if t == "people":
        return ", ".join(p.get("name") or "" for p in v or [])
    return v


# ─────────────────────────────────────────────────────────── reading values by meaning

def _words(v: Any) -> str:
    if isinstance(v, list):
        v = " ".join(str(x) for x in v)
    return re.sub(r"[^a-z0-9.+ ]+", " ", str(v or "").lower()).strip()


def platform_of(v: Any) -> str:
    w = _words(v)
    for key, out in (("linkedin", "linkedin"), ("reddit", "reddit"), ("hacker", "hacker_news"), ("hn", "hacker_news"),
                     ("stack", "stack_overflow"), ("github", "github"), ("dev.to", "devto"), ("devto", "devto"),
                     ("hashnode", "hashnode"), ("youtube", "youtube"), ("twitter", "x")):
        if re.search(rf"\b{re.escape(key)}", w):
            return out
    if re.fullmatch(r"x( .*)?", w):
        return "x"
    return "web"


def level_of(v: Any, default: str = "medium") -> str:
    w = _words(v)
    for lvl in ("high", "medium", "low"):
        if lvl in w:
            return lvl
    return {"p1": "high", "p2": "medium", "p3": "low"}.get(w, default)


def group_of(v: Any) -> str:
    w = _words(v)
    for key, out in (("switch", "switching"), ("use case", "use_case"), ("usecase", "use_case"), ("pain", "pain"),
                     ("problem", "pain"), ("tech", "tech"), ("moment", "moment"), ("event", "moment"), ("us\\b", "us"),
                     ("brand", "us"), ("mention", "us"), ("adjacent", "adjacent")):
        if re.search(rf"\b{key}", w):
            return out
    return "pain"


def post_status_of(v: Any) -> str:
    w = _words(v)
    for key, out in (("changes", "changes_needed"), ("review", "in_review"), ("ready", "ready"), ("scheduled", "scheduled"),
                     ("published", "published"), ("live", "published"), ("posted", "published"), ("fail", "failed"),
                     ("idea", "idea"), ("draft", "draft")):
        if key in w:
            return out
    return "draft"


def signal_status_of(v: Any) -> str:
    w = _words(v)
    for key, out in (("engaged", "engaged"), ("replied", "engaged"), ("done", "engaged"), ("skip", "skipped"),
                     ("ignore", "skipped"), ("draft", "drafted")):
        if key in w:
            return out
    return "new"


def asset_type_of(v: Any) -> str:
    w = _words(v)
    for key in ("blog", "doc", "code", "video"):
        if key in w:
            return key
    return "post"


def action_of(v: Any) -> str:
    w = _words(v)
    for key in ("answer", "quote", "like", "skip"):
        if key in w:
            return key
    return "reply"


def _bool(v: Any, default: bool) -> bool:
    if v is None or v == "":
        return default
    if isinstance(v, bool):
        return v
    return _words(v) in ("yes", "true", "1", "on", "active", "x")


def _num(v: Any) -> int:
    try:
        return int(float(v or 0))
    except (TypeError, ValueError):
        return 0


# ─────────────────────────────────────────────────────────── Notion API

def _client(token: str) -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=60, headers={"Authorization": f"Bearer {token}", "Notion-Version": "2022-06-28"})


def guess_kind(title: str) -> str:
    t = title.lower()
    for key, kind in (("tag", "tags"), ("signal", "signals"), ("post", "posts"), ("content", "posts")):
        if key in t:
            return kind
    return "assets"


def guess_mapping(kind: str, props: list[dict]) -> dict[str, str]:
    by_lower = {p["name"].lower().strip(): p["name"] for p in props}
    mapping: dict[str, str] = {}
    used: set[str] = set()
    title_prop = next((p["name"] for p in props if p["type"] == "title"), None)
    for field, (_, names) in FIELDS[kind].items():
        if field == TITLE_FIELD[kind] and title_prop:
            mapping[field] = title_prop
            used.add(title_prop)
            continue
        for n in names:
            if n in by_lower and by_lower[n] not in used:
                mapping[field] = by_lower[n]
                used.add(by_lower[n])
                break
    return mapping


async def inspect(token: str, url: str) -> dict:
    did = db_id(url)
    async with _client(token) as http:
        r = await http.get(f"{NOTION}/databases/{did}")
        r.raise_for_status()
        d = r.json()
    title = "".join(x.get("plain_text", "") for x in d.get("title") or []) or "Untitled database"
    props = [{"name": k, "type": v.get("type")} for k, v in (d.get("properties") or {}).items()]
    kind = guess_kind(title)
    return {"id": did, "title": title, "properties": props, "kind": kind,
            "mapping": {k: guess_mapping(k, props) for k in KINDS}}


async def _query(http: httpx.AsyncClient, did: str) -> list[dict]:
    rows, cursor = [], None
    while True:
        body: dict = {"page_size": 100}
        if cursor:
            body["start_cursor"] = cursor
        r = await http.post(f"{NOTION}/databases/{did}/query", json=body)
        r.raise_for_status()
        d = r.json()
        rows += d["results"]
        if not d.get("has_more"):
            return rows
        cursor = d["next_cursor"]


async def fetch_bundle(token: str, sources: list[dict]) -> dict:
    """sources: [{"url": link or id, "kind": tags|signals|posts|assets, "mapping": {field: column}}].
    A missing mapping is guessed from the column names."""
    bundle: dict[str, list] = {k: [] for k in KINDS}
    async with _client(token) as http:
        for src in sources:
            kind = src["kind"]
            if kind not in KINDS:
                raise ValueError(f"Unknown kind: {kind}")
            did = db_id(src["url"])
            mapping = src.get("mapping")
            if not mapping:
                res = await http.get(f"{NOTION}/databases/{did}")
                res.raise_for_status()
                meta = res.json()
                mapping = guess_mapping(kind, [{"name": k, "type": v.get("type")} for k, v in meta["properties"].items()])
            mapping = {f: col for f, col in mapping.items() if col and f in FIELDS[kind]}
            for r in await _query(http, did):
                props = r["properties"]
                row = {f: _plain(props.get(col)) for f, col in mapping.items()}
                row["ref"] = r["id"]
                if kind == "assets" and not row.get("url"):
                    row["url"] = r.get("url") if not mapping.get("url") else None
                bundle[kind].append(row)
    return bundle


def _split(s: Any) -> list[str]:
    if isinstance(s, list):
        return [str(x).strip() for x in s if str(x).strip()]
    return [x.strip().strip('"').lstrip("@") for x in str(s or "").replace("\n", ",").split(",") if x.strip()]


# ─────────────────────────────────────────────────────────── writing

async def import_bundle(workspace_id: UUID | str, bundle: dict) -> dict:
    counts = {"tags": 0, "signals": 0, "drafts": 0, "posts": 0, "assets": 0}
    tag_ids: dict[str, UUID] = {}
    async with tenant(workspace_id) as conn:
        for a in bundle.get("assets", []):
            if not a.get("title"):
                continue
            kind = asset_type_of(a.get("kind"))
            kind = kind if kind in ("blog", "doc", "video") else ("repo" if kind == "code" else "page")
            await conn.execute("insert into company.assets (workspace_id, kind, title, url, is_live) values (%s,%s,%s,%s,%s)",
                               (workspace_id, kind, a["title"], a.get("url"), _bool(a.get("live"), bool(a.get("url")))))
            counts["assets"] += 1
        for t in bundle.get("tags", []):
            if not t.get("name"):
                continue
            tid = await scalar(conn, """insert into signals.tags (workspace_id, name, "group", priority, honest_only, active)
                                        values (%s,%s,%s,%s,%s,%s) on conflict (workspace_id, name) do update set active = excluded.active returning id""",
                               (workspace_id, t["name"], group_of(t.get("group")), level_of(t.get("priority")),
                                _bool(t.get("honest_only"), False), _bool(t.get("active"), True)))
            tag_ids[t.get("ref") or t["name"]] = tid
            tag_ids[t["name"].lower()] = tid
            for ph in _split(t.get("phrases")):
                await conn.execute("insert into signals.tag_phrases (workspace_id, tag_id, phrase) values (%s,%s,%s) on conflict do nothing", (workspace_id, tid, ph))
            for ex in _split(t.get("exclude")):
                await conn.execute("insert into signals.tag_excludes (workspace_id, tag_id, term) values (%s,%s,%s) on conflict do nothing", (workspace_id, tid, ex.lower()))
            for pl in _split(t.get("platforms")):
                p = platform_of(pl)
                if p != "web":
                    await conn.execute("insert into signals.tag_platforms (workspace_id, tag_id, platform) values (%s,%s,%s) on conflict do nothing",
                                       (workspace_id, tid, p))
            counts["tags"] += 1
        for s in bundle.get("signals", []):
            link = s.get("link")
            if not link or not str(link).startswith("http"):
                continue
            platform = platform_of(s.get("platform"))
            status = signal_status_of(s.get("status"))
            sid = await scalar(conn, """insert into signals.signals (workspace_id, platform, title, link, author_name, author_followers, engagement_text,
                      posted_at, found_at, relevance, why, suggested_action, status, engaged_on, created_via)
                      values (%s,%s,%s,%s,%s,%s,%s,%s,coalesce(%s::timestamptz, now()),%s,%s,%s,%s,%s,'import')
                      on conflict (workspace_id, link_hash) do nothing returning id""",
                      (workspace_id, platform, s.get("title") or link, link, s.get("author") or None, _num(s.get("followers")) or None,
                       s.get("engagement") or None, s.get("posted") or None, s.get("found") or None, level_of(s.get("relevance")),
                       s.get("why") or None, action_of(s.get("action")), status, s.get("engaged_on") or None))
            if not sid:
                continue
            counts["signals"] += 1
            for ref in _split(s.get("tags")):
                tid = tag_ids.get(ref) or tag_ids.get(ref.lower())
                if not tid:
                    tid = await scalar(conn, "select id from signals.tags where lower(name) = lower(%s)", (ref,))
                if tid:
                    await conn.execute("insert into signals.signal_tags (workspace_id, signal_id, tag_id) values (%s,%s,%s) on conflict do nothing",
                                       (workspace_id, sid, tid))
            if s.get("draft"):
                channel = {"stack_overflow": "so_answer", "reddit": "reddit_comment", "hacker_news": "hn_comment", "github": "github_comment",
                           "devto": "devto_comment", "youtube": "youtube_comment", "linkedin": "linkedin_comment"}.get(platform, "x_reply")
                await conn.execute("""insert into engage.messages (workspace_id, purpose, channel, signal_id, body, status, created_via)
                                      values (%s,'signal_reply',%s,%s,%s,%s,'import')""",
                                   (workspace_id, channel, sid, s["draft"], "sent" if status == "engaged" else "draft"))
                counts["drafts"] += 1
        for p in bundle.get("posts", []):
            if not p.get("title"):
                continue
            status = post_status_of(p.get("status"))
            due = p.get("due_date")
            pid = await scalar(conn, """insert into content.posts (workspace_id, title, platform, asset_type, status, target, canonical_url,
                      due_date, publish_at, published_at, live_url, notes, created_via)
                      values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,'import') returning id""",
                      (workspace_id, p["title"], platform_of(p.get("platform")), asset_type_of(p.get("asset")), status, p.get("target") or None,
                       p.get("post_link") or None, str(due)[:10] if due else None, p.get("publish_date") or None,
                       p.get("publish_date") if status == "published" else None, p.get("live_url") or None, p.get("notes") or None))
            metrics = {k: _num(p.get(k)) for k in ("impressions", "reactions", "comments", "shares", "clicks", "views")}
            if any(metrics.values()) or p.get("stars"):
                await conn.execute("""insert into analytics.post_metrics_daily (workspace_id, post_id, date, impressions, reactions, comments, shares, clicks, views, stars, forks)
                                      values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                                   (workspace_id, pid, date.today(), *metrics.values(), _num(p.get("stars")) or None, _num(p.get("forks")) or None))
            counts["posts"] += 1
    return counts
