"""Links for the content hub: the topic is the single source of truth for Blog/Doc/Code URLs.

Pure helpers (markers, post-now links, link replacement) plus a public link check that never signs in.
"""

from __future__ import annotations

import re
from urllib.parse import quote, urlparse

import httpx

from ..config import settings

KINDS = ("blog", "doc", "code")
MARKERS = {"blog": "{BLOG}", "doc": "{DOC}", "code": "{CODE}"}
SIGN_IN_HINTS = ("/login", "/signin", "/sign-in", "/sign_in", "/auth/", "accounts.google.com", "/sso", "/session")


def topic_link(topic: dict | None, kind: str | None) -> str | None:
    """The topic's current URL for blog/doc/code (None when there's no topic or no link yet)."""
    if not topic or kind not in KINDS:
        return None
    return topic.get(f"{kind}_url") or None


def fill_markers(text: str | None, topic: dict | None, only_live: bool = True) -> str:
    """Replace {BLOG}/{DOC}/{CODE} with the topic's links. Markers whose link isn't live (or is empty) stay."""
    out = text or ""
    if not topic:
        return out
    for kind, marker in MARKERS.items():
        url = topic.get(f"{kind}_url")
        if url and (topic.get(f"{kind}_live") or not only_live):
            out = out.replace(marker, url)
    return out


def open_markers(text: str | None) -> list[str]:
    return [m for m in MARKERS.values() if m in (text or "")]


def replace_link(text: str | None, old: str | None, new: str | None, kind: str, live: bool) -> str:
    """When a topic link moves, swap the old URL in a draft for the new one, or for the marker while not live."""
    out = text or ""
    if not old or old == new:
        return out
    return out.replace(old, new if (new and live) else MARKERS[kind])


def post_now_url(platform: str, title: str | None, link: str | None, target: str | None = None) -> str | None:
    """One-click links that open the platform's own form; the person submits it themselves."""
    if platform == "hacker_news" and link:
        return f"https://news.ycombinator.com/submitlink?u={quote(link, safe='')}&t={quote((title or '')[:80], safe='')}"
    if platform == "stack_overflow" and target and target.startswith("http"):
        return target                                  # the question to answer
    if platform == "reddit" and target:
        sub = target.replace("r/", "").strip().strip("/")
        if sub and re.fullmatch(r"[A-Za-z0-9_]+", sub):
            return f"https://www.reddit.com/r/{sub}/submit"
    return None


def norm_url(url: str) -> str:
    """Same rule as the url_hash column: lower-case, no trailing slash. Also drops fragments and tracking bits."""
    u = (url or "").strip()
    u = re.sub(r"[?&](utm_[^=&]+|ref|source)=[^&#]*", "", u)
    u = u.split("#", 1)[0]
    return u.rstrip("/")


def looks_signed_in(url: str) -> bool:
    path = (urlparse(url).netloc + urlparse(url).path).lower()
    return any(h in path for h in SIGN_IN_HINTS)


async def check_link(url: str, http: httpx.AsyncClient | None = None) -> dict:
    """Is the URL public? HEAD, then GET, no cookies or tokens. A redirect to a sign-in page counts as not public."""
    if not url or not url.startswith(("http://", "https://")):
        return {"url": url, "ok": False, "status": None, "final_url": None, "reason": "Not a web link"}
    own = http is None
    http = http or httpx.AsyncClient(timeout=15, follow_redirects=True, headers={"User-Agent": settings().user_agent})
    try:
        status, final = None, url
        try:
            r = await http.head(url)
            status, final = r.status_code, str(r.url)
        except httpx.HTTPError:
            pass
        if status is None or status >= 400 or status == 405:
            r = await http.get(url)
            status, final = r.status_code, str(r.url)
        if looks_signed_in(final) and not looks_signed_in(url):
            return {"url": url, "ok": False, "status": status, "final_url": final, "reason": "Asks to sign in"}
        ok = status is not None and status < 400
        return {"url": url, "ok": ok, "status": status, "final_url": final,
                "reason": None if ok else ("Not found or private" if status in (401, 403, 404) else f"Answered {status}")}
    except httpx.HTTPError as e:
        return {"url": url, "ok": False, "status": None, "final_url": None, "reason": f"Couldn't reach it ({type(e).__name__})"}
    finally:
        if own:
            await http.aclose()
