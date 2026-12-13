"""Source adapters: fetch recent public posts that might be signals.

Ported from the live-signals routine (cells 1-4). Each adapter returns Candidates; matching and the
quality gate happen later. Adapters never post, like, reply or follow anything.
"""

from __future__ import annotations

import asyncio
import html
import re
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Iterable
from urllib.parse import quote_plus

import feedparser
import httpx

from ..config import settings

TAG_RE = re.compile(r"<[^>]+>")


def clean(text: str | None, limit: int = 600) -> str:
    return re.sub(r"\s+", " ", html.unescape(TAG_RE.sub(" ", text or ""))).strip()[:limit]


@dataclass
class Candidate:
    platform: str
    link: str
    title: str
    text: str = ""
    author: str | None = None
    score: int | None = None
    comments: int | None = None
    views: int | None = None
    posted_at: datetime | None = None
    engagement: str = ""
    extra: dict = field(default_factory=dict)        # e.g. {"unanswered": True, "author_association": "OWNER"}


@dataclass
class FetchResult:
    platform: str
    candidates: list[Candidate]
    error: str | None = None


def _ts(seconds: float | int | None) -> datetime | None:
    return datetime.fromtimestamp(seconds, timezone.utc) if seconds else None


def _iso(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00"))
    except ValueError:
        return None


def _quote(p: str) -> str:
    return f'"{p}"' if " " in p else p


def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=25, headers={"User-Agent": settings().user_agent}, follow_redirects=True)


# ─────────────────────────────────────────────────────── Hacker News (Algolia), last 24 h, one search per phrase

async def hacker_news(phrases: Iterable[str], since_hours: int = 24) -> FetchResult:
    since = int(time.time() - since_hours * 3600)
    out: list[Candidate] = []
    sem = asyncio.Semaphore(8)
    async with _client() as http:
        async def one(ph: str) -> None:
            async with sem:
                r = await http.get("https://hn.algolia.com/api/v1/search_by_date", params={
                    "query": f'"{ph}"', "advancedSyntax": "true", "typoTolerance": "false",
                    "numericFilters": f"created_at_i>{since}", "hitsPerPage": 20})
                r.raise_for_status()
                for h in r.json().get("hits", []):
                    story_title = h.get("story_title") or h.get("title") or ""
                    if "who is hiring" in story_title.lower():
                        continue
                    is_comment = bool(h.get("comment_text"))
                    out.append(Candidate(
                        platform="hacker_news",
                        link=f"https://news.ycombinator.com/item?id={h['objectID']}",
                        title=h.get("title") or f"Comment on: {story_title}",
                        text=clean(h.get("comment_text") or h.get("story_text") or ""),
                        author=h.get("author"),
                        score=None if is_comment else (h.get("points") or 0),
                        comments=None if is_comment else (h.get("num_comments") or 0),
                        posted_at=_iso(h.get("created_at")),
                        engagement="comment" if is_comment else f"{h.get('points') or 0} points · {h.get('num_comments') or 0} comments",
                        extra={"is_comment": is_comment}))
        try:
            await asyncio.gather(*(one(p) for p in phrases))
        except httpx.HTTPError as e:
            return FetchResult("hacker_news", out, f"Hacker News: {e}")
    return FetchResult("hacker_news", out)


# ─────────────────────────────────────────────────────── Reddit search RSS (JSON endpoints return 403), last day

async def reddit(tag_phrase_groups: Iterable[list[str]], subreddits: Iterable[str] = ()) -> FetchResult:
    out: list[Candidate] = []
    urls: list[str] = []
    # Pack phrases from many tags into as few searches as possible (Reddit rate-limits anonymous reads hard).
    batch: list[str] = []
    for p in sorted({_quote(p) for phrases in tag_phrase_groups for p in phrases}):
        if batch and len(" OR ".join(batch + [p])) > 480:
            urls.append(f"https://www.reddit.com/search.rss?q={quote_plus(' OR '.join(batch))}&sort=new&t=day")
            batch = []
        batch.append(p)
    if batch:
        urls.append(f"https://www.reddit.com/search.rss?q={quote_plus(' OR '.join(batch))}&sort=new&t=day")
    for sub in subreddits:
        urls.append(f"https://www.reddit.com/r/{sub.removeprefix('r/')}/new.rss")
    err = None
    async with _client() as http:
        for url in urls:
            try:
                r = await http.get(url)
                if r.status_code == 429:
                    await asyncio.sleep(10)
                    r = await http.get(url)
                    if r.status_code == 429:
                        return FetchResult("reddit", out, "Reddit: rate-limited, partial results")
                r.raise_for_status()
            except httpx.HTTPError as e:
                err = f"Reddit: {e}"
                continue
            feed = feedparser.parse(r.text)
            for e in feed.entries:
                link = e.get("link", "")
                sub = re.search(r"/r/([^/]+)/", link)
                out.append(Candidate(
                    platform="reddit", link=link, title=e.get("title", ""),
                    text=clean(e.get("summary", "")), author=(e.get("author") or "").removeprefix("/u/"),
                    posted_at=_iso(e.get("updated") or e.get("published")),
                    engagement=f"r/{sub.group(1)}" if sub else "",
                    extra={"subreddit": sub.group(1) if sub else None}))
            await asyncio.sleep(2)
    return FetchResult("reddit", out, err)


# ─────────────────────────────────────────────────────── Stack Overflow: unanswered questions in tags, last 72 h

async def stack_overflow(tags: Iterable[str], since_hours: int = 72) -> FetchResult:
    since = int(time.time() - since_hours * 3600)
    out: list[Candidate] = []
    async with _client() as http:
        for tg in tags:
            try:
                r = await http.get("https://api.stackexchange.com/2.3/search/advanced", params={
                    "order": "desc", "sort": "creation", "tagged": tg, "fromdate": since, "answers": 0,
                    "site": "stackoverflow", "pagesize": 50, "filter": "withbody"})
                r.raise_for_status()
            except httpx.HTTPError as e:
                return FetchResult("stack_overflow", out, f"Stack Overflow: {e}")
            for q in r.json().get("items", []):
                out.append(Candidate(
                    platform="stack_overflow", link=q["link"], title=html.unescape(q["title"]),
                    text=clean(q.get("body", "")) + " " + " ".join(q.get("tags", [])),
                    author=(q.get("owner") or {}).get("display_name"),
                    score=q.get("score", 0), views=q.get("view_count", 0), comments=0,
                    posted_at=_ts(q.get("creation_date")),
                    engagement=f"{q.get('score', 0)} score · {q.get('view_count', 0)} views · unanswered",
                    extra={"unanswered": True, "so_tag": tg}))
    return FetchResult("stack_overflow", out)


# ─────────────────────────────────────────────────────── GitHub issues: 5 ORs per query, ~2.2 s apart, last 72 h

async def github(tag_phrase_groups: Iterable[list[str]], since_hours: int = 72) -> FetchResult:
    since = datetime.fromtimestamp(time.time() - since_hours * 3600, timezone.utc).strftime("%Y-%m-%d")
    headers = {"Accept": "application/vnd.github+json"}
    if settings().github_token:
        headers["Authorization"] = f"Bearer {settings().github_token}"
    out: list[Candidate] = []
    async with _client() as http:
        for phrases in tag_phrase_groups:
            terms = [_quote(p) for p in phrases]
            for i in range(0, len(terms), 5):
                q = " OR ".join(terms[i:i + 5]) + f" is:issue is:open created:>={since}"
                try:
                    r = await http.get("https://api.github.com/search/issues", params={"q": q, "per_page": 20}, headers=headers)
                    if r.status_code in (403, 429):
                        hint = "" if settings().github_token else " (add a GitHub token for higher limits)"
                        return FetchResult("github", out, f"GitHub: rate-limited, partial results{hint}")
                    r.raise_for_status()
                except httpx.HTTPError as e:
                    return FetchResult("github", out, f"GitHub: {e}")
                for it in r.json().get("items", []):
                    out.append(Candidate(
                        platform="github", link=it["html_url"], title=it.get("title", ""),
                        text=clean(it.get("body") or ""), author=(it.get("user") or {}).get("login"),
                        comments=it.get("comments", 0), posted_at=_iso(it.get("created_at")),
                        engagement=f"{it.get('comments', 0)} comments · {it.get('author_association')}",
                        extra={"author_association": it.get("author_association")}))
                await asyncio.sleep(2.2)
    return FetchResult("github", out)


# ─────────────────────────────────────────────────────── dev.to articles by tag, last 72 h

async def devto(tags: Iterable[str], since_hours: int = 72) -> FetchResult:
    cutoff = datetime.fromtimestamp(time.time() - since_hours * 3600, timezone.utc)
    out: list[Candidate] = []
    async with _client() as http:
        for tag in tags:
            try:
                r = await http.get("https://dev.to/api/articles", params={"tag": tag, "per_page": 30})
                r.raise_for_status()
            except httpx.HTTPError as e:
                return FetchResult("devto", out, f"dev.to: {e}")
            for a in r.json():
                posted = _iso(a.get("published_at"))
                if posted and posted < cutoff:
                    continue
                out.append(Candidate(
                    platform="devto", link=a["url"], title=a.get("title", ""),
                    text=(a.get("description") or "") + " " + " ".join(a.get("tag_list") or []),
                    author=(a.get("user") or {}).get("username"),
                    score=a.get("public_reactions_count", 0), comments=a.get("comments_count", 0), posted_at=posted,
                    engagement=f"{a.get('public_reactions_count', 0)} reactions · {a.get('comments_count', 0)} comments"))
            await asyncio.sleep(1.5)
    return FetchResult("devto", out)


# ─────────────────────────────────────────────────────── YouTube: one search per tag group, last 72 h

async def youtube(group_phrases: dict[str, list[str]], api_key: str, since_hours: int = 72) -> FetchResult:
    if not api_key:
        return FetchResult("youtube", [], "YouTube: no API key connected")
    after = datetime.fromtimestamp(time.time() - since_hours * 3600, timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    snippets: dict[str, dict] = {}
    async with _client() as http:
        try:
            for phrases in group_phrases.values():
                r = await http.get("https://www.googleapis.com/youtube/v3/search", params={
                    "part": "snippet", "q": "|".join(_quote(p) for p in phrases)[:480], "type": "video",
                    "order": "date", "maxResults": 25, "relevanceLanguage": "en", "publishedAfter": after, "key": api_key})
                r.raise_for_status()
                for it in r.json().get("items", []):
                    snippets[it["id"]["videoId"]] = it["snippet"]
            ids = list(snippets)
            stats: dict[str, dict] = {}
            for i in range(0, len(ids), 50):
                r = await http.get("https://www.googleapis.com/youtube/v3/videos", params={
                    "part": "statistics", "id": ",".join(ids[i:i + 50]), "key": api_key})
                r.raise_for_status()
                for v in r.json().get("items", []):
                    stats[v["id"]] = v.get("statistics", {})
        except httpx.HTTPError as e:
            return FetchResult("youtube", [], f"YouTube: {e}")
    out = []
    for vid, s in snippets.items():
        st = stats.get(vid, {})
        views, comments = int(st.get("viewCount", 0) or 0), int(st.get("commentCount", 0) or 0)
        out.append(Candidate(
            platform="youtube", link=f"https://www.youtube.com/watch?v={vid}", title=html.unescape(s.get("title", "")),
            text=clean(s.get("description", "")), author=s.get("channelTitle"), views=views, comments=comments,
            posted_at=_iso(s.get("publishedAt")), engagement=f"{views} views · {comments} comments" if st else "views unknown",
            extra={"stats_known": bool(st)}))
    return FetchResult("youtube", out)


# ─────────────────────────────────────────────────────── RSS (competitor blogs), last 26 h

async def rss(urls: Iterable[str], since_hours: int = 26) -> FetchResult:
    cutoff = datetime.fromtimestamp(time.time() - since_hours * 3600, timezone.utc)
    out: list[Candidate] = []
    err = None
    async with _client() as http:
        for url in urls:
            try:
                r = await http.get(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh) Chrome/120"})
                r.raise_for_status()
            except httpx.HTTPError as e:
                err = f"RSS {url}: {e}"
                continue
            for e in feedparser.parse(r.text).entries:
                posted = None
                for k in ("published_parsed", "updated_parsed"):
                    if e.get(k):
                        posted = datetime(*e[k][:6], tzinfo=timezone.utc)
                        break
                if posted and posted < cutoff:
                    continue
                out.append(Candidate(platform="rss", link=e.get("link", ""), title=e.get("title", ""),
                                     text=clean(e.get("summary", "")), posted_at=posted, extra={"feed": url}))
    return FetchResult("rss", out, err)
