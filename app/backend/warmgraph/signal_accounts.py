"""Companies found live from public signals.

When the signal engine keeps a signal, its author is looked up on free public profiles:
  GitHub      -> users API (name, company, blog, location, twitter_username); "@org" companies via the orgs API
  dev.to      -> users API (name, location, website, github / twitter usernames; GitHub then gives the company)
  Stack Overflow -> question owner + user profile (location, website). No company field.
  LinkedIn    -> the author line the extension captured ("Name, Title at Company")
  X, Reddit, Hacker News -> the username only (no company unless the profile states one)

A known company is normalised, matched to an existing account (name, domain, aliases) or created with
origin 'signal' (never the workspace's own company or a competitor; personal, freelance and student values are
skipped). The person is upserted with what they did (the signal, with its link), the signal gets person_id /
account_id, and a 'signal' activity lands on the account timeline. Free APIs only; nothing is sent anywhere.
"""

from __future__ import annotations

import asyncio
import html
import logging
import re
from uuid import UUID

import httpx
from psycopg import AsyncConnection

from .config import settings
from .db import fetch, fetch_one, scalar, tenant
from .network import _core, build_matchers, domain_stem, match_company

log = logging.getLogger(__name__)

DEVTO_PAUSE_S = 1.0
HANDLED = ("github", "devto", "stack_overflow", "linkedin", "x", "reddit", "hacker_news")
# Company values that are not a company we could sell to.
SKIP_SEARCH = re.compile(
    r"\b(freelanc\w*|self[\s-]?employed|student|universit\w*|college|school|phd|retired|unemployed|open to work|looking for|"
    r"software foundation)\b", re.I)
SKIP_EXACT = {"none", "n/a", "na", "-", "home", "me", "myself", "personal", "self", "independent", "consultant", "contractor",
              "freelance", "various", "stealth", "stealth startup", "open source", "opensource", "apache", "github", "hobby",
              "private", "confidential", "unknown", "nothing", "everywhere", "earth", "internet"}
SUFFIX = re.compile(r"[\s,]+(inc|incorporated|llc|l\.l\.c|ltd|limited|gmbh|corp|corporation|co|plc|s\.?a|ag|b\.?v|oy|ab|srl|sas|pte|pty)\.?$", re.I)

# login -> profile (None = no such user). Shared across runs in this process; free APIs have tight limits.
_CACHE: dict[str, dict | None] = {}


class RateLimited(Exception):
    pass


# ─────────────────────────────────────────────────────────── normalising

def clean_company(raw: str | None) -> str | None:
    """'@acme-inc, @other' -> 'acme-inc'; 'Acme, Inc.' -> 'Acme'; personal/freelance/student values -> None."""
    if not raw:
        return None
    if raw.strip().lower() in SKIP_EXACT:
        return None
    s = re.sub(r"^https?://(www\.)?", "", raw.strip())
    s = re.split(r"[;|/]|,(?!\s*(?:inc|llc|ltd)\b)|\s@|\s+and\s+", s, flags=re.I)[0].strip()
    s = s.lstrip("@").strip(" .-")
    for _ in range(2):
        s = SUFFIX.sub("", s).strip(" ,.")
    if len(s) < 2 or len(s) > 80 or s.lower() in SKIP_EXACT or SKIP_SEARCH.search(s):
        return None
    return s


def parse_linkedin_author(author: str | None) -> dict:
    """'Sage Pierce, Principal Software Engineer at Indeed' -> name, title, company."""
    if not author:
        return {}
    name, _, rest = author.partition(",")
    name = name.strip()
    if not name or re.match(r"(?i)^(commenter|someone|linkedin member)\b", name):
        return {}
    title, company = rest.strip(), None
    m = re.search(r"\s(?:at|@)\s+(.+)$", rest)
    if m:
        company = m.group(1).strip()
        title = rest[: m.start()].strip(" ,")
    return {"name": name, "title": title or None, "company": company}


def handle_of(sig: dict) -> str | None:
    """The author's username. dev.to and X links carry it; GitHub, Reddit and HN store it as the author."""
    link = sig.get("link") or ""
    m = {"devto": r"dev\.to/([\w-]+)/", "x": r"(?:x|twitter)\.com/(\w+)/status"}.get(sig["platform"])
    if m and (hit := re.search(m, link)):
        return hit.group(1)
    h = re.sub(r"^(/?u/|@)", "", (sig.get("author_handle") or sig.get("author_name") or "").strip())
    if not h or h.lower().endswith("[bot]") or (" " in h and sig["platform"] != "linkedin"):
        return None
    return h


# ─────────────────────────────────────────────────────────── public profiles

def _client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=15, headers={"User-Agent": "warmgraph-signals"}, follow_redirects=True)


def _gh_headers() -> dict:
    h = {"Accept": "application/vnd.github+json"}
    if settings().github_token:
        h["Authorization"] = f"Bearer {settings().github_token}"
    return h


async def _get(http: httpx.AsyncClient, url: str, key: str, **kw) -> dict | None:
    if key in _CACHE:
        return _CACHE[key]
    r = await http.get(url, **kw)
    if r.status_code in (403, 429):
        raise RateLimited(url)
    data = r.json() if r.status_code == 200 else None
    _CACHE[key] = data
    return data


async def github_profile(http: httpx.AsyncClient, login: str) -> dict | None:
    u = await _get(http, f"https://api.github.com/users/{login}", f"gh:{login.lower()}", headers=_gh_headers())
    if not u:
        return None
    company, domain = u.get("company"), None
    org = (company or "").strip()
    if org.startswith("@") and re.fullmatch(r"@[\w.-]+", org.split()[0].rstrip(",")):
        o = await _get(http, f"https://api.github.com/orgs/{org.split()[0].rstrip(',')[1:]}",
                       f"gho:{org.lower()}", headers=_gh_headers())
        if o:
            company = o.get("name") or o.get("login") or company
            domain = o.get("blog") or None
    blog = u.get("blog") or None
    if blog and not blog.startswith("http"):
        blog = "https://" + blog
    return {"name": u.get("name"), "login": u.get("login") or login, "company": company, "domain": domain,
            "site": blog, "location": u.get("location"), "x_handle": u.get("twitter_username"),
            "profile": u.get("html_url") or f"https://github.com/{login}"}


async def devto_profile(http: httpx.AsyncClient, username: str) -> dict | None:
    u = await _get(http, "https://dev.to/api/users/by_username", f"dev:{username.lower()}", params={"url": username})
    if not u:
        return None
    out = {"name": u.get("name"), "login": None, "company": None, "domain": None, "site": u.get("website_url") or None,
           "location": u.get("location"), "x_handle": u.get("twitter_username"), "profile": f"https://dev.to/{username}"}
    if u.get("github_username"):
        gh = await github_profile(http, u["github_username"])
        if gh:
            out.update({k: v for k, v in gh.items() if v and k not in ("profile",)})
        out["login"] = u["github_username"]
    return out


async def stack_overflow_profile(http: httpx.AsyncClient, link: str) -> dict | None:
    m = re.search(r"/questions/(\d+)", link or "")
    if not m:
        return None
    key = getattr(settings(), "stackexchange_key", "")
    params = {"site": "stackoverflow", **({"key": key} if key else {})}
    q = await _get(http, f"https://api.stackexchange.com/2.3/questions/{m.group(1)}", f"soq:{m.group(1)}", params=params)
    owner = ((q or {}).get("items") or [{}])[0].get("owner") or {}
    uid = owner.get("user_id")
    if not uid:
        return None
    u = await _get(http, f"https://api.stackexchange.com/2.3/users/{uid}", f"sou:{uid}", params=params)
    item = ((u or {}).get("items") or [owner])[0]
    return {"name": html.unescape(item.get("display_name") or owner.get("display_name") or ""), "login": None, "company": None,
            "domain": None, "site": item.get("website_url") or None, "location": item.get("location"), "x_handle": None,
            "profile": item.get("link") or owner.get("link")}


async def resolve_author(http: httpx.AsyncClient, sig: dict) -> dict | None:
    """Who wrote this signal: {name, login, company, domain, site, location, x_handle, profile, title}."""
    p, h = sig["platform"], handle_of(sig)
    if p == "github" and h:
        return await github_profile(http, h)
    if p == "devto" and h:
        if f"dev:{h.lower()}" not in _CACHE:
            await asyncio.sleep(DEVTO_PAUSE_S)      # dev.to answers 429 to quick bursts
        return await devto_profile(http, h)
    if p == "stack_overflow":
        return await stack_overflow_profile(http, sig["link"])
    if p == "linkedin":
        li = parse_linkedin_author(sig.get("author_name"))
        return {"name": li["name"], "title": li["title"], "company": li["company"], "profile": None} if li else None
    if p == "x" and h:
        return {"name": h, "x_handle": h, "profile": f"https://x.com/{h}"}
    if p == "reddit" and h:
        return {"name": h, "profile": f"https://www.reddit.com/user/{h}"}
    if p == "hacker_news" and h:
        return {"name": h, "profile": f"https://news.ycombinator.com/user?id={h}"}
    return None


# ─────────────────────────────────────────────────────────── accounts

async def _excluded(conn: AsyncConnection, workspace_id) -> list:
    """Matchers for the workspace's own company and every competitor ('Apache Kafka / Confluent' -> both names)."""
    rows = await fetch(conn, "select name, domain from core.workspaces where id = %s", (workspace_id,))
    for c in await fetch(conn, "select name, domain from company.competitors"):
        parts = [x.strip() for x in c["name"].split("/") if x.strip()]
        rows += [{"name": n, "domain": c["domain"] if i == 0 else None} for i, n in enumerate(parts)]
    return build_matchers([{"id": f"x{i}", **r} for i, r in enumerate(rows)], [])


async def match_or_create_account(conn: AsyncConnection, workspace_id, company: str, domain: str | None,
                                  state: dict) -> tuple[str | None, bool]:
    """(account_id, created). None when the company is ours, a competitor, or not a company."""
    name = clean_company(company)
    if not name:
        return None, False
    if match_company(name, state["excluded"]):
        return None, False
    stem = domain_stem(domain)
    if stem and any(m.core == stem for m in state["excluded"]):
        return None, False
    dom = re.sub(r"^https?://(www\.)?", "", domain or "").split("/")[0].lower() or None
    if dom:
        aid = await scalar(conn, "select id from crm.accounts where lower(domain) = %s", (dom,))
        if aid:
            return str(aid), False
    m = match_company(name, state["matchers"])
    if m and m.exact:
        return m.account_id, False
    if m and len(_core(name)) >= 4:
        return m.account_id, False
    aid = await scalar(conn, """insert into crm.accounts (workspace_id, name, domain, origin) values (%s,%s,%s,'signal')
                                on conflict (workspace_id, domain) do update set updated_at = now() returning id""",
                       (workspace_id, name, dom))
    if company.strip().lstrip("@") != name:
        await conn.execute("insert into crm.account_aliases (workspace_id, account_id, alias) values (%s,%s,%s) on conflict do nothing",
                           (workspace_id, aid, company.strip().lstrip("@")))
    state["matchers"] = build_matchers([{"id": str(aid), "name": name, "domain": dom}], []) + state["matchers"]
    return str(aid), True


async def upsert_person(conn: AsyncConnection, workspace_id, sig: dict, prof: dict, account_id: str | None) -> str:
    did = sig["title"]
    login = prof.get("login") if sig["platform"] in ("github", "devto") else None
    x = (prof.get("x_handle") or "").lstrip("@") or None
    profile = prof.get("profile")
    site = prof.get("site") or (profile if sig["platform"] in ("reddit", "hacker_news", "stack_overflow") else None)
    existing = None
    if login:
        existing = await fetch_one(conn, "select id from crm.people where lower(github_login) = lower(%s) order by created_at limit 1", (login,))
    if not existing and x:
        existing = await fetch_one(conn, "select id from crm.people where lower(x_handle) = lower(%s) order by created_at limit 1", (x,))
    if not existing and site:
        existing = await fetch_one(conn, "select id from crm.people where site = %s order by created_at limit 1", (site,))
    if not existing and sig["platform"] == "linkedin" and prof.get("name"):
        existing = await fetch_one(conn, """select id from crm.people where lower(full_name) = lower(%s)
                                            and coalesce(lower(company_name),'') = coalesce(lower(%s),'') limit 1""",
                                   (prof["name"], prof.get("company")))
    company_name = clean_company(prof.get("company")) or (prof.get("company") or None)
    if existing:
        await conn.execute("""update crm.people set account_id = coalesce(account_id, %s), github_login = coalesce(github_login, %s),
                              x_handle = coalesce(x_handle, %s), site = coalesce(site, %s), location = coalesce(location, %s),
                              company_name = coalesce(company_name, %s), title = coalesce(title, %s),
                              lead_source = coalesce(lead_source, 'signal'), what_they_did = %s, what_they_did_url = %s,
                              updated_at = now() where id = %s""",
                           (account_id, login, x, site, prof.get("location"), company_name, prof.get("title"), did, sig["link"], existing["id"]))
        return str(existing["id"])
    pid = await scalar(conn, """insert into crm.people (workspace_id, account_id, full_name, title, github_login, x_handle, site, location,
                                company_name, lead_source, origin, what_they_did, what_they_did_url, is_technical)
                                values (%s,%s,%s,%s,%s,%s,%s,%s,%s,'signal','signal',%s,%s,%s) returning id""",
                       (workspace_id, account_id, (prof.get("name") or login or x or handle_of(sig) or "Unknown").strip(), prof.get("title"),
                        login, x, site, prof.get("location"), company_name, did, sig["link"],
                        True if sig["platform"] in ("github", "stack_overflow", "devto") else None))
    return str(pid)


# ─────────────────────────────────────────────────────────── the hook and the backfill

async def link_signal_authors(conn: AsyncConnection, workspace_id: UUID | str, limit: int = 50,
                              signal_ids: list | None = None, http: httpx.AsyncClient | None = None) -> dict:
    """Resolve the authors of kept signals that have no person yet. Safe to run again: done signals are skipped.
    Stops calling a platform's API once it rate-limits; those signals are retried on the next run."""
    where = ["s.person_id is null", "s.platform = any(%s::core.platform[])", "coalesce(s.author_name, s.author_handle) is not null",
             "coalesce(s.author_handle, s.author_name) not like '%%[bot]'"]
    params: list = [list(HANDLED)]
    if signal_ids is not None:
        if not signal_ids:
            return {"checked": 0, "people": 0, "accounts_created": 0, "accounts_matched": 0, "rate_limited": []}
        where.append("s.id = any(%s::uuid[])"); params.append([str(i) for i in signal_ids])
    sigs = await fetch(conn, f"""select s.id, s.platform::text, s.title, s.link, s.author_name, s.author_handle, s.posted_at, s.found_at
                                 from signals.signals s where {' and '.join(where)} order by s.found_at desc limit %s""", (*params, limit))
    out = {"checked": len(sigs), "people": 0, "accounts_created": 0, "accounts_matched": 0, "rate_limited": []}
    if not sigs:
        return out
    accts = await fetch(conn, "select id, name, domain from crm.accounts")
    aliases = await fetch(conn, "select account_id, alias from crm.account_aliases")
    state = {"matchers": build_matchers(accts, aliases), "excluded": await _excluded(conn, workspace_id)}
    limited: set[str] = set()
    own = http is None
    http = http or _client()
    try:
        for s in sigs:
            if s["platform"] in limited:
                continue
            try:
                prof = await resolve_author(http, s)
            except RateLimited:
                limited.add(s["platform"])
                continue
            except (httpx.HTTPError, ValueError) as e:
                log.warning("author lookup failed for %s: %r", s["link"], e)
                continue
            if not prof or not (prof.get("name") or prof.get("login")):
                continue
            aid, created = (None, False)
            if prof.get("company"):
                aid, created = await match_or_create_account(conn, workspace_id, prof["company"], prof.get("domain"), state)
            pid = await upsert_person(conn, workspace_id, s, prof, aid)
            if aid is None:
                aid = await scalar(conn, "select account_id from crm.people where id = %s", (pid,))
                aid = str(aid) if aid else None
            out["people"] += 1
            if aid:
                out["accounts_created" if created else "accounts_matched"] += 1
            await conn.execute("update signals.signals set person_id = %s, account_id = coalesce(account_id, %s) where id = %s",
                               (pid, aid, s["id"]))
            if not await fetch_one(conn, "select 1 from crm.activities where ref_table = 'signals.signals' and ref_id = %s", (s["id"],)):
                await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, summary, url, ref_table, ref_id)
                                      values (%s,%s,%s,'signal',coalesce(%s,%s,now()),%s,%s,'signals.signals',%s)""",
                                   (workspace_id, aid, pid, s["posted_at"], s["found_at"], s["title"], s["link"], s["id"]))
    finally:
        if own:
            await http.aclose()
    out["rate_limited"] = sorted(limited)
    return out


async def after_save(workspace_id: UUID | str, saved: list[dict]) -> None:
    """Called by the signal engine once a run's signals are saved. Never fails the run."""
    try:
        async with tenant(workspace_id) as conn:
            res = await link_signal_authors(conn, workspace_id, limit=100, signal_ids=[s["id"] for s in saved])
        log.info("signal authors linked: %s", res)
    except Exception as e:  # noqa: BLE001 - a lookup problem must never lose a signals run
        log.warning("linking signal authors failed: %r", e)
