"""[script] steps of the market map: free public APIs only (GitHub, Stack Exchange, pypistats, PyPI, npm, crates.io).

No model is called here. Every request is kept as a raw pull (G4) through `Pulls`, failures and rate limits
become gaps instead of errors, and the pure helpers below are unit-tested.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from typing import Any
from urllib.parse import quote, urlparse

import httpx

from .config import settings

log = logging.getLogger(__name__)

GH = "https://api.github.com"
SE = "https://api.stackexchange.com/2.3"


# ─────────────────────────────────────────────────────── raw pulls (G4)

@dataclass
class Pulls:
    """Collects every API pull and model output of one phase; written to research.raw_pulls when the phase saves."""
    items: list[tuple[str, str, Any]] = field(default_factory=list)
    gaps: list[str] = field(default_factory=list)
    calls: int = 0

    def add(self, provider: str, summary: str, payload: Any) -> None:
        self.items.append((provider, summary[:500], _strip_private(payload)))

    def gap(self, text: str) -> None:
        if text not in self.gaps:
            self.gaps.append(text)


def _strip_private(payload: Any) -> Any:
    """Never keep e-mail addresses, even in raw pulls."""
    if isinstance(payload, dict):
        return {k: _strip_private(v) for k, v in payload.items() if k not in ("email", "notification_email")}
    if isinstance(payload, list):
        return [_strip_private(v) for v in payload]
    return payload


# ─────────────────────────────────────────────────────── pure helpers

def repo_slug(value: str | None) -> str | None:
    """'https://github.com/a/b/tree/main' / 'github.com/a/b' / 'a/b' → 'a/b'."""
    if not value:
        return None
    v = value.strip()
    if "github.com" in v:
        path = urlparse(v if "://" in v else "https://" + v).path
    elif re.fullmatch(r"[\w.-]+/[\w.-]+", v):
        path = v
    else:
        return None
    parts = [p for p in path.split("/") if p]
    if len(parts) < 2:
        return None
    return f"{parts[0]}/{parts[1].removesuffix('.git')}"


def parse_day(value: str | None) -> date | None:
    """'2026-07-02' / '2026-07' / '2026' / ISO datetime → a date (first of the month/year when partial)."""
    if not value:
        return None
    m = re.match(r"^\s*(\d{4})(?:-(\d{1,2})(?:-(\d{1,2}))?)?", str(value))
    if not m:
        return None
    try:
        return date(int(m.group(1)), int(m.group(2) or 1), int(m.group(3) or 1))
    except ValueError:
        return None


def parse_month(value: str | None) -> str | None:
    """A signal month as YYYY-MM, or None when the source gave no usable month."""
    m = re.match(r"^\s*(\d{4})-(\d{1,2})", str(value or ""))
    if not m or not 1 <= int(m.group(2)) <= 12:
        return None
    return f"{m.group(1)}-{int(m.group(2)):02d}"


def gh_issue_query(phrases: list[str], repos: list[str], year: int) -> str:
    """GitHub issue search: up to 5 phrases OR'ed (the API allows 5 operators), issues only, one year, scoped to repos."""
    tail = f" is:issue created:{year}-01-01..{year}-12-31"
    q = ""
    for t in [p.replace('"', "").strip()[:80] for p in phrases if p and p.strip()][:5]:
        nxt = f'{q} OR "{t}"' if q else f'"{t}"'
        if len(nxt + tail) > 250:
            break
        q = nxt
    q += tail
    for r in repos:
        nxt = q + f" repo:{r}"
        if len(nxt) > 250:                               # GitHub caps queries at 256 characters
            break
        q = nxt
    return q


def total_count(payload: Any) -> int | None:
    """GitHub search → total_count; Stack Exchange (filter=total) → total."""
    if not isinstance(payload, dict):
        return None
    for k in ("total_count", "total"):
        v = payload.get(k)
        if isinstance(v, int) and v >= 0:
            return v
    return None


_SUFFIXES = r"\b(inc|incorporated|ltd|limited|llc|llp|gmbh|ag|sa|sas|bv|nv|plc|corp|corporation|co|company|pvt|private|oy|ab|as|srl|spa|kk|pte|holdings?|group|technologies|technology|labs?)\b"


def norm_company(value: str | None) -> str:
    """GitHub company fields are free text: '@Globex Inc.' → 'globex'."""
    v = (value or "").lower().strip()
    v = re.sub(r"https?://(www\.)?", "", v)
    v = re.sub(r"\.(com|io|ai|dev|co|net|org|in|de|uk|tech|app)\b.*$", "", v)
    v = v.replace("@", " ").replace("&", " and ")
    v = re.sub(r"[^a-z0-9 ]+", " ", v)
    v = re.sub(_SUFFIXES, " ", v)
    return re.sub(r"\s+", " ", v).strip()


def company_parts(value: str | None) -> list[str]:
    """'@acme, ex-@globex / Initech' → the separate companies, normalised (ex-/former employers are dropped)."""
    out = []
    for part in re.split(r"[,/|;]| and |\+", (value or "").lower()):
        if re.search(r"\b(ex|former|formerly|prev|previously)\b", part):
            continue
        n = norm_company(part)
        if n:
            out.append(n)
    return out


def match_account(company: str | None, aliases: dict[str, Any]) -> Any | None:
    """Anchored alias match: a company part must equal an alias, or start with it followed by a word break
    ('globex payments' → 'globex'). Aliases shorter than 3 letters never match, to avoid false positives."""
    best, best_len = None, 0
    for part in company_parts(company):
        for alias, account in aliases.items():
            a = norm_company(alias)
            if len(a) < 3:
                continue
            if part == a or re.match(rf"^{re.escape(a)}\b", part):
                if len(a) > best_len:
                    best, best_len = account, len(a)
    return best


def linkedin_search_url(name: str, company: str | None = None) -> str:
    q = " ".join(filter(None, [name, company]))
    return f"https://www.linkedin.com/search/results/people/?keywords={quote(q)}"


def is_bot(login: str | None, kind: str | None = None) -> bool:
    lg = (login or "").lower()
    return kind == "Bot" or lg.endswith("[bot]") or lg.endswith("-bot") or lg in ("dependabot", "renovate", "github-actions")


def growth_pct(now_total: int, then_total: int | None) -> float | None:
    if then_total is None or then_total <= 0:
        return None
    return round((now_total - then_total) / then_total * 100, 1)


# ─────────────────────────────────────────────────────── HTTP with rate limits

class RateLimited(Exception):
    pass


class Api:
    """Thin client: GitHub (token if set), Stack Exchange and registries. Waits briefly on rate limits,
    stops a source for the rest of the phase when its limit is spent, and never raises on a failed call."""

    def __init__(self, pulls: Pulls, github_token: str = "", max_github: int = 120, max_se: int = 60):
        self.pulls = pulls
        self.token = github_token
        self.left = {"github": max_github, "stackexchange": max_se}
        self.blocked: set[str] = set()
        self.http = httpx.AsyncClient(timeout=20, follow_redirects=True, headers={"User-Agent": settings().user_agent})

    async def close(self):
        await self.http.aclose()

    async def get(self, source: str, url: str, params: dict | None = None, headers: dict | None = None,
                  keep: bool = True, summary: str | None = None) -> tuple[Any, httpx.Response | None]:
        if source in self.blocked:
            return None, None
        if source in self.left:
            if self.left[source] <= 0:
                self.blocked.add(source)
                self.pulls.gap(f"{source}: call budget for this phase used up; later items were not pulled")
                return None, None
            self.left[source] -= 1
        h = dict(headers or {})
        if source == "github":
            h.setdefault("Accept", "application/vnd.github+json")
            if self.token:
                h["Authorization"] = f"Bearer {self.token}"
        for attempt in range(2):
            try:
                self.pulls.calls += 1
                r = await self.http.get(url, params=params, headers=h)
            except httpx.HTTPError as e:
                self.pulls.gap(f"{source}: {url} failed ({type(e).__name__})")
                return None, None
            if source == "github" and r.status_code in (403, 429):
                wait = _github_wait(r)
                if attempt == 0 and wait is not None and wait <= 60:
                    await asyncio.sleep(wait)
                    continue
                self.blocked.add(source)
                self.pulls.gap("github: rate limit reached" + ("" if self.token else " (no GitHub token set)") + "; later items were not pulled")
                return None, r
            break
        try:
            data = r.json()
        except ValueError:
            data = None
        if source == "stackexchange" and isinstance(data, dict):
            if data.get("backoff"):
                await asyncio.sleep(min(int(data["backoff"]), 30))
            if data.get("quota_remaining") == 0 or data.get("error_id") == 502:
                self.blocked.add(source)
                self.pulls.gap("stack exchange: daily quota reached")
        if r.status_code >= 400:
            self.pulls.gap(f"{source}: {urlparse(url).path} returned {r.status_code}")
            if keep:
                self.pulls.add(source, summary or f"GET {url} {params or ''} → {r.status_code}", data)
            return None, r
        if keep:
            self.pulls.add(source, summary or f"GET {url} {params or ''}", _trim(data))
        return data, r


def _github_wait(r: httpx.Response) -> float | None:
    if r.headers.get("retry-after"):
        try:
            return float(r.headers["retry-after"])
        except ValueError:
            return None
    if r.headers.get("x-ratelimit-remaining") == "0" and r.headers.get("x-ratelimit-reset"):
        return max(0.0, int(r.headers["x-ratelimit-reset"]) - datetime.now(timezone.utc).timestamp()) + 1
    return None


def _trim(data: Any, n: int = 30) -> Any:
    """Keep raw pulls useful but small: long lists keep their first items, search results keep counts."""
    if isinstance(data, list):
        return data[:n]
    if isinstance(data, dict) and isinstance(data.get("items"), list):
        return {**data, "items": data["items"][:5]}
    return data


def _last_page(r: httpx.Response | None) -> int | None:
    m = re.search(r'[?&]page=(\d+)>; rel="last"', (r.headers.get("link", "") if r is not None else ""))
    return int(m.group(1)) if m else None


# ─────────────────────────────────────────────────────── 01 adoption

async def repo_stats(api: Api, slug: str) -> dict | None:
    d, _ = await api.get("github", f"{GH}/repos/{slug}", summary=f"repo {slug}")
    if not isinstance(d, dict) or "stargazers_count" not in d:
        return None
    return {"slug": d.get("full_name") or slug, "stars": d["stargazers_count"], "forks": d.get("forks_count", 0),
            "pushed_at": d.get("pushed_at"), "url": d.get("html_url") or f"https://github.com/{slug}"}


async def _star_at(api: Api, slug: str, page: int) -> tuple[datetime | None, int]:
    """starred_at of the first star on a page of 100 (oldest first), and how many stars that page holds."""
    d, _ = await api.get("github", f"{GH}/repos/{slug}/stargazers", params={"per_page": 100, "page": page},
                         headers={"Accept": "application/vnd.github.star+json"}, keep=False)
    if not isinstance(d, list) or not d:
        return None, 0
    try:
        return datetime.fromisoformat(d[0]["starred_at"].replace("Z", "+00:00")), len(d)
    except (KeyError, ValueError, TypeError):
        return None, len(d)


async def star_history(api: Api, slug: str, total: int, points: int = 5) -> list[tuple[str, int]]:
    """Dated star counts sampled from the stargazer list (GitHub only pages the first 40,000 stars)."""
    pages = (total + 99) // 100
    if total <= 0 or pages > 400:
        return []
    picks = sorted({max(1, round(1 + i * (pages - 1) / max(1, points - 1))) for i in range(points)})
    out = []
    for p in picks:
        at, _ = await _star_at(api, slug, p)
        if at:
            out.append((at.date().isoformat(), (p - 1) * 100 + 1))
    out.append((date.today().isoformat(), total))
    api.pulls.add("github", f"star history {slug}", out)
    return out


async def stars_before(api: Api, slug: str, total: int, cutoff: datetime) -> int | None:
    """How many stars the repo had at `cutoff` (binary search over stargazer pages; ≤ 9 calls)."""
    pages = (total + 99) // 100
    if total <= 0 or pages > 400:
        return None
    lo, hi, first_after = 1, pages, None
    while lo <= hi:
        mid = (lo + hi) // 2
        at, _ = await _star_at(api, slug, mid)
        if at is None:
            return None
        if at >= cutoff:
            first_after, hi = mid, mid - 1
        else:
            lo = mid + 1
    if first_after is None:
        return total
    return (first_after - 1) * 100


async def package_downloads(api: Api, registry: str, name: str) -> dict | None:
    """Last-month downloads and the last release date for one package."""
    reg = registry.lower()
    if reg in ("pypi", "python", "pip"):
        d, _ = await api.get("pypistats", f"https://pypistats.org/api/packages/{quote(name.lower())}/recent", summary=f"pypistats {name}")
        meta, _ = await api.get("pypi", f"https://pypi.org/pypi/{quote(name)}/json", keep=False)
        if not isinstance(d, dict) or "data" not in d:
            return None
        last = None
        if isinstance(meta, dict):
            files = meta.get("urls") or []
            last = (files[0].get("upload_time") or "")[:10] if files else None
        return {"monthly": d["data"].get("last_month"), "registry": "PyPI", "last_release": last,
                "url": f"https://pypistats.org/packages/{name.lower()}"}
    if reg in ("npm", "node", "javascript", "js"):
        d, _ = await api.get("npm", f"https://api.npmjs.org/downloads/point/last-month/{name}", summary=f"npm {name}")
        if not isinstance(d, dict) or "downloads" not in d:
            return None
        return {"monthly": d["downloads"], "registry": "npm", "last_release": None, "url": f"https://www.npmjs.com/package/{name}"}
    if reg in ("crates", "crates.io", "cargo", "rust"):
        d, _ = await api.get("crates", f"https://crates.io/api/v1/crates/{quote(name)}", summary=f"crates {name}")
        c = d.get("crate") if isinstance(d, dict) else None
        if not c:
            return None
        return {"monthly": round((c.get("recent_downloads") or 0) / 3), "registry": "crates.io",
                "last_release": (c.get("updated_at") or "")[:10] or None, "url": f"https://crates.io/crates/{name}",
                "note": "crates.io reports 90 days; shown as a monthly average"}
    api.pulls.gap(f"downloads: no free API used for {registry} ({name})")
    return None


async def adoption_pulls(api: Api, repos: list[dict], packages: list[dict]) -> dict:
    """repos: [{slug, vendor, own}], packages: [{name, registry, vendor, own}] → measured values."""
    out: dict[str, list] = {"repos": [], "packages": []}
    cutoff = datetime.now(timezone.utc) - timedelta(days=365)
    for r in repos:
        st = await repo_stats(api, r["slug"])
        if not st:
            api.pulls.gap(f"github: {r['slug']} not found")
            continue
        row = {**r, **st, "growth_12m_pct": None, "history": []}
        if api.token or r.get("own"):                    # growth costs up to 9 calls; skip on the anonymous 60/h limit
            then = await stars_before(api, st["slug"], st["stars"], cutoff)
            row["growth_12m_pct"] = growth_pct(st["stars"], then)
            if then is None and st["stars"] > 40000:
                api.pulls.gap(f"github: 12-month star growth for {st['slug']} not found (over 40,000 stars)")
        if r.get("own"):
            row["history"] = await star_history(api, st["slug"], st["stars"])
        out["repos"].append(row)
    if not api.token and any(not r.get("own") for r in repos):
        api.pulls.gap("github: 12-month star growth for competitors needs a GitHub token")
    for p in packages:
        d = await package_downloads(api, p.get("registry", ""), p["name"])
        if d and d.get("monthly") is not None:
            out["packages"].append({**p, **d})
        elif d is None:
            api.pulls.gap(f"downloads: {p['name']} ({p.get('registry')}) not found")
    return out


# ─────────────────────────────────────────────────────── 02 problem counts

async def pain_counts(api: Api, pains: list[dict], repos: list[str], years: list[int]) -> dict[str, dict[str, dict[int, int]]]:
    """pains: [{key, phrases}] → {key: {'github': {year: n}, 'stack_overflow': {year: n}}}. Counts are floors."""
    out: dict[str, dict[str, dict[int, int]]] = {}
    for p in pains:
        phrases = [x for x in p.get("phrases", []) if x and len(x.strip()) >= 3]
        if not phrases:
            continue
        res: dict[str, dict[int, int]] = {"github": {}, "stack_overflow": {}}
        for y in years:
            q = gh_issue_query(phrases, repos, y)
            d, _ = await api.get("github", f"{GH}/search/issues", params={"q": q, "per_page": 1}, summary=f"issues {p['key']} {y}: {q}")
            n = total_count(d)
            if n is not None:
                res["github"][y] = n
            start = int(datetime(y, 1, 1, tzinfo=timezone.utc).timestamp())
            end = int(datetime(y + 1, 1, 1, tzinfo=timezone.utc).timestamp()) - 1
            d, _ = await api.get("stackexchange", f"{SE}/search/advanced",
                                 params={"q": phrases[0], "site": "stackoverflow", "fromdate": start, "todate": end, "filter": "total"},
                                 summary=f"stack overflow {p['key']} {y}: {phrases[0]}")
            n = total_count(d)
            if n is not None:
                res["stack_overflow"][y] = n
            await asyncio.sleep(2.1 if api.token else 6.1)   # search API: 30/min with a token, 10/min without
        out[p["key"]] = res
    return out


async def topic_items(api: Api, topics: list[dict], per_query: int = 10) -> list[dict]:
    """Recent GitHub issues and Stack Overflow questions for each listening topic (first two phrases), so problems are
    found from a wider sample than the day's kept signals. topics: [{name, phrases}] → [{url, title, date, source, author}]."""
    out: list[dict] = []
    seen: set[str] = set()

    def add(url, title, day, source, author):
        if url and url.rstrip("/").lower() not in seen:
            seen.add(url.rstrip("/").lower())
            out.append({"url": url, "title": (title or "")[:200], "date": day, "source": source, "author": author, "topic": t["name"]})

    for t in topics:
        for phrase in [x for x in t.get("phrases", []) if x and len(x.strip()) >= 3][:2]:
            d, _ = await api.get("github", f"{GH}/search/issues",
                                 params={"q": f'"{phrase}" is:issue', "sort": "created", "order": "desc", "per_page": per_query},
                                 summary=f"issues for topic {t['name']}: {phrase}")
            for it in (d or {}).get("items", []) if isinstance(d, dict) else []:
                add(it.get("html_url"), it.get("title"), (it.get("created_at") or "")[:10], "github", (it.get("user") or {}).get("login"))
            d, _ = await api.get("stackexchange", f"{SE}/search/advanced",
                                 params={"q": phrase, "site": "stackoverflow", "sort": "creation", "order": "desc", "pagesize": per_query},
                                 summary=f"stack overflow for topic {t['name']}: {phrase}")
            for q in (d or {}).get("items", []) if isinstance(d, dict) else []:
                day = datetime.fromtimestamp(q["creation_date"], tz=timezone.utc).date().isoformat() if q.get("creation_date") else ""
                add(q.get("link"), html.unescape(q.get("title") or ""), day, "stack_overflow", (q.get("owner") or {}).get("display_name"))
            await asyncio.sleep(2.1 if api.token else 6.1)
    return out


async def github_profiles(api: Api, logins: list[str], max_social: int = 30) -> dict[str, dict]:
    """Public GitHub profile for each login: name, company, location, bio, followers and the links they list."""
    out: dict[str, dict] = {}
    for login in list(dict.fromkeys(l for l in logins if l and not is_bot(l)))[:60]:
        u, _ = await api.get("github", f"{GH}/users/{login}", summary=f"profile {login}")
        if not isinstance(u, dict) or "login" not in u or u.get("type") == "Bot":
            continue
        links = []
        if max_social > 0:
            max_social -= 1
            s, _ = await api.get("github", f"{GH}/users/{login}/social_accounts", summary=f"social accounts {login}")
            links = [x.get("url") for x in s if isinstance(x, dict) and x.get("url")] if isinstance(s, list) else []
        if u.get("blog"):
            links.append(u["blog"] if "://" in u["blog"] else "https://" + u["blog"])
        if u.get("twitter_username"):
            links.append(f"https://x.com/{u['twitter_username']}")
        out[login.lower()] = {"login": u["login"], "name": u.get("name") or u["login"], "company": u.get("company"),
                              "location": u.get("location"), "followers": u.get("followers") or 0, "bio": (u.get("bio") or "")[:200],
                              "links": list(dict.fromkeys(links)), "kinds": ["signal_author"], "facts": []}
    return out


# ─────────────────────────────────────────────────────── 06 people

async def people_pulls(api: Api, own_repos: list[str], max_profiles: int = 50, max_social: int = 30) -> list[dict]:
    """The product's community from its own repos (last 12 months): commit authors, issue and PR authors,
    and recent stargazers with a company or ≥ 50 followers. Returns one candidate per login with dated facts."""
    since = (datetime.now(timezone.utc) - timedelta(days=365))
    people: dict[str, dict] = {}

    def note(login, kind, fact=None, url=None):
        if not login or is_bot(login):
            return
        p = people.setdefault(login, {"login": login, "kinds": set(), "facts": []})
        p["kinds"].add(kind)
        if fact and len(p["facts"]) < 4:
            p["facts"].append({"text": fact, "url": url})

    for slug in own_repos[:3]:
        d, _ = await api.get("github", f"{GH}/repos/{slug}/commits", params={"since": since.isoformat(), "per_page": 100}, summary=f"commits {slug}")
        for c in d if isinstance(d, list) else []:
            a = c.get("author") or {}
            if a.get("type") == "Bot":
                continue
            when = ((c.get("commit") or {}).get("author") or {}).get("date", "")[:7]
            msg = ((c.get("commit") or {}).get("message") or "").splitlines()[0][:100]
            note(a.get("login"), "contributor", f"commit in {slug} ({when}): {msg}", c.get("html_url"))
        for page in (1, 2):
            d, _ = await api.get("github", f"{GH}/repos/{slug}/issues",
                                 params={"state": "all", "since": since.isoformat(), "per_page": 100, "page": page, "sort": "created", "direction": "desc"},
                                 summary=f"issues and PRs {slug} p{page}")
            items = d if isinstance(d, list) else []
            for it in items:
                if (it.get("created_at") or "") < since.isoformat()[:10]:
                    continue
                u = it.get("user") or {}
                if u.get("type") == "Bot":
                    continue
                kind = "pr_author" if it.get("pull_request") else "issue_author"
                what = "PR" if kind == "pr_author" else "issue"
                note(u.get("login"), kind, f"{what} #{it.get('number')} in {slug} ({(it.get('created_at') or '')[:7]}): {(it.get('title') or '')[:100]}", it.get("html_url"))
            if len(items) < 100:
                break
        d, r = await api.get("github", f"{GH}/repos/{slug}/stargazers", params={"per_page": 100}, keep=False)
        last = _last_page(r) or 1
        if last > 1 and last <= 400:
            d, _ = await api.get("github", f"{GH}/repos/{slug}/stargazers", params={"per_page": 100, "page": last},
                                 headers={"Accept": "application/vnd.github.star+json"}, summary=f"recent stargazers {slug}")
        for s in d if isinstance(d, list) else []:
            u = s.get("user", s)
            note(u.get("login"), "stargazer", f"starred {slug}" + (f" ({s['starred_at'][:7]})" if s.get("starred_at") else ""), f"https://github.com/{slug}")

    order = {"contributor": 0, "pr_author": 1, "issue_author": 2, "stargazer": 3}
    ranked = sorted(people.values(), key=lambda p: (min(order[k] for k in p["kinds"]), -len(p["facts"])))
    out = []
    social_left = max_social
    for p in ranked[:max_profiles]:
        u, _ = await api.get("github", f"{GH}/users/{p['login']}", summary=f"profile {p['login']}")
        if not isinstance(u, dict) or "login" not in u:
            continue
        if u.get("type") == "Bot":
            continue
        followers = u.get("followers") or 0
        if p["kinds"] == {"stargazer"} and not u.get("company") and followers < 50:
            continue
        links = []
        if social_left > 0:
            social_left -= 1
            s, _ = await api.get("github", f"{GH}/users/{p['login']}/social_accounts", summary=f"social accounts {p['login']}")
            links = [x.get("url") for x in s if isinstance(x, dict) and x.get("url")] if isinstance(s, list) else []
        if u.get("blog"):
            links.append(u["blog"] if "://" in u["blog"] else "https://" + u["blog"])
        if u.get("twitter_username"):
            links.append(f"https://x.com/{u['twitter_username']}")
        out.append({"login": u["login"], "name": u.get("name") or u["login"], "company": u.get("company"),
                    "location": u.get("location"), "followers": followers, "bio": (u.get("bio") or "")[:160],
                    "links": list(dict.fromkeys(links)), "kinds": sorted(p["kinds"]), "facts": p["facts"]})
    return out
