"""Warm network (skill 10 · relationships), kept in Warmgraph's own CRM.

A team member uploads their LinkedIn connections export. Each connection becomes a person (upserted by LinkedIn URL)
plus a `crm.network_connections` row owned by that member. The connection's listed company is matched to accounts with
anchored alias patterns (account name, domain stem, `crm.account_aliases`). Every match waits in a review list
(`crm.network_matches`) until someone confirms it, because same-name companies and ex-employees are common.

Only counts and the top people per account are shown elsewhere; raw exports are never stored and emails never leave
the CRM.
"""

from __future__ import annotations

import csv
import io
import re
from dataclasses import dataclass, field
from datetime import date, datetime
from uuid import UUID

from psycopg import AsyncConnection

from .db import fetch

# ─────────────────────────────────────────────────────────── parsing

HEADER_KEYS = {"first name", "last name", "url", "company", "position"}


@dataclass
class Row:
    first_name: str
    last_name: str
    url: str
    email: str | None
    company: str
    position: str
    connected_on: date | None

    @property
    def full_name(self) -> str:
        return " ".join(x for x in (self.first_name, self.last_name) if x).strip()


@dataclass
class Parsed:
    rows: list[Row] = field(default_factory=list)
    total: int = 0
    no_company: int = 0
    no_link: int = 0
    duplicates: int = 0


def _norm_header(h: str) -> str:
    return re.sub(r"\s+", " ", (h or "").replace("﻿", "").strip().lower())


def normalize_linkedin(url: str) -> str:
    u = (url or "").strip()
    if not u:
        return ""
    u = re.sub(r"^https?://", "", u, flags=re.I)
    u = re.sub(r"^([a-z]{2,3}\.)?linkedin\.com", "www.linkedin.com", u, flags=re.I)
    u = u.split("?")[0].split("#")[0].rstrip("/")
    if not u.lower().startswith("www.linkedin.com/"):
        return ""
    return "https://www.linkedin.com/" + u.split("/", 1)[1].lower()


def _date(s: str) -> date | None:
    s = (s or "").strip()
    for fmt in ("%d %b %Y", "%d %B %Y", "%Y-%m-%d", "%m/%d/%Y", "%m/%d/%y", "%b %d, %Y"):
        try:
            return datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return None


def parse_connections(text: str) -> Parsed:
    """Parse LinkedIn's Connections.csv. The export starts with a few 'Notes:' lines before the header row."""
    text = text.lstrip("﻿")
    lines = text.splitlines()
    start = None
    for i, line in enumerate(lines[:50]):
        cells = {_norm_header(c) for c in next(csv.reader([line]), [])}
        if {"first name", "last name"} <= cells and ("company" in cells or "url" in cells):
            start = i
            break
    if start is None:
        raise ValueError("This doesn't look like a LinkedIn connections export: no 'First Name, Last Name, …' header found.")
    reader = csv.DictReader(io.StringIO("\n".join(lines[start:])))
    reader.fieldnames = [_norm_header(h) for h in reader.fieldnames or []]
    out = Parsed()
    seen: set[str] = set()
    for r in reader:
        get = lambda k: (r.get(k) or "").strip()  # noqa: E731
        if not any(get(k) for k in ("first name", "last name", "url", "company")):
            continue
        out.total += 1
        company = get("company")
        if not company:
            out.no_company += 1
            continue
        url = normalize_linkedin(get("url"))
        if not url:
            out.no_link += 1
            continue
        if url in seen:
            out.duplicates += 1
            continue
        seen.add(url)
        email = get("email address").lower() or None
        out.rows.append(Row(get("first name"), get("last name"), url, email if email and "@" in email else None,
                            company, get("position"), _date(get("connected on"))))
    return out


# ─────────────────────────────────────────────────────────── seniority

SENIORITY: list[tuple[int, re.Pattern]] = [
    (1, re.compile(r"\b(cto|cpto|cdo|cio|chief)\b", re.I)),
    (2, re.compile(r"\b(evp|svp|vice president|vp|head of|general manager|gm)\b", re.I)),
    (3, re.compile(r"\b(director|distinguished|fellow)\b", re.I)),
    (4, re.compile(r"\b(principal|staff|architect|senior manager|engineering manager|em|lead|tech lead)\b", re.I)),
]
TECHNICAL = re.compile(r"\b(engineer\w*|platform|data|infra\w*|architect\w*|technolog\w*|tech|sre|reliability|devops|cloud|"
                       r"backend|software|systems?|ml|ai|developer|streaming|cto|cpto|cdo|cio)\b", re.I)
LEFT = re.compile(r"\b(ex[-\s]|former(ly)?|previously|retired|open to work|seeking)\b", re.I)


def seniority(title: str | None) -> int | None:
    """1 CTO/Chief, 2 VP/Head/GM, 3 Director/Distinguished, 4 Principal/Staff/Lead/EM, None otherwise."""
    t = title or ""
    for rank, rx in SENIORITY:
        if rx.search(t):
            return rank
    return None


def is_technical(title: str | None) -> bool:
    return bool(TECHNICAL.search(title or ""))


# ─────────────────────────────────────────────────────────── company matching

LEGAL = re.compile(r"\b(inc|incorporated|llc|ltd|limited|gmbh|corp|corporation|co|company|plc|sa|ag|bv|nv|oy|ab|as|srl|sas|pte|pty|kk|"
                   r"holdings?|group|technologies|technology|labs?|software|systems)\b\.?", re.I)


def normalize_company(name: str) -> str:
    s = (name or "").lower().replace("&", " and ")
    s = re.sub(r"\(.*?\)", " ", s)
    s = re.sub(r"[^\w\s]", " ", s)
    return re.sub(r"\s+", " ", s).strip()


def _core(name: str) -> str:
    return re.sub(r"\s+", " ", LEGAL.sub(" ", normalize_company(name))).strip()


def domain_stem(domain: str | None) -> str | None:
    if not domain:
        return None
    d = re.sub(r"^https?://", "", domain.lower()).removeprefix("www.").split("/")[0]
    parts = d.split(".")
    if len(parts) < 2:
        return None
    stem = parts[-3] if len(parts) >= 3 and parts[-2] in ("co", "com", "net", "org", "ac") else parts[-2]
    return stem if len(stem) >= 3 else None


@dataclass
class Matcher:
    account_id: str
    name: str
    alias: str
    pattern: re.Pattern
    core: str


def build_matchers(accounts: list[dict], aliases: list[dict]) -> list[Matcher]:
    """accounts: [{id, name, domain}], aliases: [{account_id, alias}]. Patterns are anchored at the start of the
    listed company and end on a word boundary, so 'glean' matches 'Glean Technologies' but not 'Gleaner'."""
    by_acct: dict[str, set[str]] = {}
    names = {}
    for a in accounts:
        aid = str(a["id"])
        names[aid] = a["name"]
        s = by_acct.setdefault(aid, set())
        for v in (a.get("name"), domain_stem(a.get("domain"))):
            if v:
                s.add(v)
    for al in aliases:
        by_acct.setdefault(str(al["account_id"]), set()).add(al["alias"])
    out: list[Matcher] = []
    for aid, vals in by_acct.items():
        for v in vals:
            core = _core(v) or normalize_company(v)
            if len(core) < 2:
                continue
            out.append(Matcher(aid, names.get(aid, v), v, re.compile(r"^" + re.escape(core) + r"(?:\b|$)"), core))
    out.sort(key=lambda m: -len(m.core))   # longest alias wins ("acme cloud" before "acme")
    return out


@dataclass
class Match:
    account_id: str
    account_name: str
    alias: str
    exact: bool


def match_company(company: str, matchers: list[Matcher]) -> Match | None:
    c = _core(company) or normalize_company(company)
    if not c:
        return None
    for m in matchers:
        if m.pattern.search(c):
            return Match(m.account_id, m.name, m.alias, c == m.core)
    return None


def match_flags(m: dict) -> list[str]:
    """Reasons a reviewer should look twice. m has: company_listed, matched_on, exact, title."""
    flags = []
    if not m.get("exact"):
        flags.append("Listed company is longer than the account name: check it's the same company")
    if len(_core(m.get("matched_on") or "")) <= 4:
        flags.append("Short name: same-name companies are common")
    if LEFT.search(m.get("title") or ""):
        flags.append("Title suggests they may have left")
    return flags


# ─────────────────────────────────────────────────────────── import

async def import_connections(conn: AsyncConnection, workspace_id: UUID | str, member_user_id: UUID | str, text: str) -> dict:
    parsed = parse_connections(text)
    imp = (await fetch(conn, """insert into crm.network_imports (workspace_id, member_user_id, rows, source)
                                values (%s,%s,%s,'linkedin_csv') returning id""", (workspace_id, member_user_id, parsed.total)))[0]["id"]
    rows = parsed.rows
    # one email per person: drop emails repeated inside this export
    counts: dict[str, int] = {}
    for r in rows:
        if r.email:
            counts[r.email] = counts.get(r.email, 0) + 1
    emails = [r.email if r.email and counts[r.email] == 1 else None for r in rows]

    before = {r["linkedin_url"] for r in await fetch(conn, "select linkedin_url from crm.people where linkedin_url = any(%s)",
                                                    ([r.url for r in rows],))}
    people = await fetch(conn, """
        insert into crm.people (workspace_id, full_name, title, company_name, linkedin_url, email, seniority, is_technical,
                                origin, lead_source, linkedin_mark)
        select %s, x.n, nullif(x.t, ''), x.c, x.u,
               case when x.e is null or exists (select 1 from crm.people q where q.email = x.e and q.linkedin_url is distinct from x.u)
                    then null else x.e end,
               x.s, x.tech, 'network', 'LinkedIn connections', 'self'
        from unnest(%s::text[], %s::text[], %s::text[], %s::text[], %s::text[], %s::int[], %s::bool[]) as x(n, t, c, u, e, s, tech)
        on conflict (workspace_id, linkedin_url) do update set
          title = coalesce(excluded.title, crm.people.title),
          company_name = excluded.company_name,
          seniority = coalesce(excluded.seniority, crm.people.seniority),
          is_technical = excluded.is_technical or coalesce(crm.people.is_technical, false),
          email = coalesce(crm.people.email, excluded.email),
          linkedin_mark = coalesce(crm.people.linkedin_mark, 'self')
        returning id, linkedin_url, account_id""",
        (workspace_id, [r.full_name or r.url.rsplit("/", 1)[-1] for r in rows], [r.position for r in rows], [r.company for r in rows],
         [r.url for r in rows], emails, [seniority(r.position) for r in rows], [is_technical(r.position) for r in rows]))
    pid = {p["linkedin_url"]: p for p in people}

    await conn.execute("""
        insert into crm.network_connections (workspace_id, member_user_id, person_id, connected_on, import_id)
        select %s, %s, x.p, x.d, %s from unnest(%s::uuid[], %s::date[]) as x(p, d)
        on conflict (member_user_id, person_id) do update set connected_on = excluded.connected_on, import_id = excluded.import_id""",
        (workspace_id, member_user_id, imp, [pid[r.url]["id"] for r in rows], [r.connected_on for r in rows]))

    accounts = await fetch(conn, "select id, name, domain from crm.accounts")
    aliases = await fetch(conn, "select account_id, alias from crm.account_aliases")
    matchers = build_matchers(accounts, aliases)
    m_person, m_acct, m_company, m_alias, m_exact, m_status = [], [], [], [], [], []
    for r in rows:
        m = match_company(r.company, matchers)
        if not m:
            continue
        p = pid[r.url]
        m_person.append(p["id"]); m_acct.append(m.account_id); m_company.append(r.company); m_alias.append(m.alias)
        m_exact.append(m.exact)
        m_status.append("confirmed" if p["account_id"] and str(p["account_id"]) == m.account_id else "pending")
    new_matches = 0
    if m_person:
        res = await fetch(conn, """
            insert into crm.network_matches (workspace_id, person_id, account_id, company_listed, matched_on, exact, status)
            select %s, x.p, x.a, x.c, x.al, x.ex, x.st::crm.match_status
            from unnest(%s::uuid[], %s::uuid[], %s::text[], %s::text[], %s::bool[], %s::text[]) as x(p, a, c, al, ex, st)
            on conflict (person_id, account_id) do update set company_listed = excluded.company_listed
            returning (xmax = 0) as inserted, status::text""",
            (workspace_id, m_person, m_acct, m_company, m_alias, m_exact, m_status))
        new_matches = sum(1 for x in res if x["inserted"] and x["status"] == "pending")
    await conn.execute("update crm.network_imports set matched = %s where id = %s", (len(m_person), imp))
    return {"rows": parsed.total, "kept": len(rows), "dropped_no_company": parsed.no_company, "dropped_no_link": parsed.no_link,
            "duplicates": parsed.duplicates, "people_new": sum(1 for r in rows if r.url not in before),
            "people_updated": sum(1 for r in rows if r.url in before), "matched": len(m_person), "to_review": new_matches}


# ─────────────────────────────────────────────────────────── summaries

TOP_PER_ACCOUNT = 8


def _initials(name: str | None, email: str | None) -> str:
    base = (name or email or "?").strip()
    parts = [p for p in re.split(r"[\s._-]+", base.split("@")[0]) if p]
    return ("".join(p[0] for p in parts[:2]) or "?").upper()


async def members(conn: AsyncConnection) -> list[dict]:
    rows = await fetch(conn, """
        select u.id user_id, u.name, u.email,
               (select count(*)::int from crm.network_connections n where n.member_user_id = u.id) connections,
               (select max(imported_at) from crm.network_imports i where i.member_user_id = u.id) last_import
        from core.workspace_members m join core.users u on u.id = m.user_id
        where m.workspace_id = core.current_workspace() order by u.name nulls last, u.email""")
    for r in rows:
        r["initials"] = _initials(r["name"], r["email"])
        r.pop("email")       # member emails stay out of network views
    return rows


WARM_SQL = """
    select p.id person_id, p.account_id, p.full_name, p.title, p.linkedin_url, p.seniority, coalesce(p.is_technical, false) technical,
           array_agg(distinct n.member_user_id) members
    from crm.people p join crm.network_connections n on n.person_id = p.id
    where p.account_id is not null {extra}
      and not exists (select 1 from crm.network_matches x where x.person_id = p.id and x.account_id = p.account_id and x.status = 'rejected')
    group by p.id"""


def _rank(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda r: (r["seniority"] or 9, not r["technical"], -len(r["members"]), r["full_name"]))


async def summary(conn: AsyncConnection) -> dict:
    """Per account: total people with a warm path, counts per member, top ~8 people (no emails)."""
    mem = await members(conn)
    names = {str(m["user_id"]): m for m in mem}
    warm = await fetch(conn, WARM_SQL.format(extra=""))
    accts = await fetch(conn, "select id, name, priority from crm.accounts order by priority nulls last, name")
    by: dict[str, list[dict]] = {}
    for w in warm:
        w["members"] = [str(x) for x in w["members"]]
        by.setdefault(str(w["account_id"]), []).append(w)
    out, no_path = [], []
    for a in accts:
        ppl = by.get(str(a["id"]), [])
        if not ppl:
            no_path.append({"id": a["id"], "name": a["name"], "priority": a["priority"]})
            continue
        per = {uid: sum(1 for p in ppl if uid in p["members"]) for uid in names}
        out.append({"account_id": a["id"], "name": a["name"], "priority": a["priority"], "total": len(ppl),
                    "per_member": [{"user_id": uid, "initials": names[uid]["initials"], "n": n} for uid, n in per.items()],
                    "top": [_person_out(p, names) for p in _rank(ppl)[:TOP_PER_ACCOUNT]]})
    out.sort(key=lambda r: (-r["total"], r["priority"] or 9, r["name"]))
    multi = sum(1 for w in warm if len(w["members"]) > 1)
    pending = (await fetch(conn, "select count(*)::int n from crm.network_matches where status = 'pending'"))[0]["n"]
    return {"members": mem, "accounts": out, "no_path": no_path, "known_to_several": multi, "to_review": pending}


def _person_out(p: dict, names: dict) -> dict:
    return {"person_id": p["person_id"], "full_name": p["full_name"], "title": p["title"], "linkedin_url": p["linkedin_url"],
            "seniority": p["seniority"], "technical": p["technical"],
            "known_by": [{"user_id": u, "name": names[u]["name"], "initials": names[u]["initials"]} for u in p["members"] if u in names],
            "several": len(p["members"]) > 1}


async def warm_paths(conn: AsyncConnection, account_id: UUID | str) -> list[dict]:
    names = {str(m["user_id"]): m for m in await members(conn)}
    rows = await fetch(conn, WARM_SQL.format(extra="and p.account_id = %s"), (account_id,))
    for r in rows:
        r["members"] = [str(x) for x in r["members"]]
    return [_person_out(p, names) for p in _rank(rows)]


async def review_list(conn: AsyncConnection, status: str = "pending", limit: int = 300) -> list[dict]:
    rows = await fetch(conn, """
        select m.id, m.status::text, m.company_listed, m.matched_on, m.exact, a.id account_id, a.name account_name,
               p.id person_id, p.full_name, p.title, p.linkedin_url,
               (select array_agg(distinct coalesce(u.name, split_part(u.email, '@', 1))) from crm.network_connections n
                  join core.users u on u.id = n.member_user_id where n.person_id = p.id) known_by
        from crm.network_matches m join crm.people p on p.id = m.person_id join crm.accounts a on a.id = m.account_id
        where m.status = %s::crm.match_status order by m.exact, a.name, p.seniority nulls last, p.full_name limit %s""", (status, limit))
    for r in rows:
        r["flags"] = match_flags(r)
    return rows


async def review(conn: AsyncConnection, match_ids: list[str], status: str, user_id: UUID | str | None) -> int:
    rows = await fetch(conn, """update crm.network_matches set status = %s::crm.match_status, reviewed_by = %s, reviewed_at = now()
                                where id = any(%s::uuid[]) returning person_id, account_id""", (status, user_id, match_ids))
    for r in rows:
        if status == "confirmed":
            await conn.execute("update crm.people set account_id = %s where id = %s", (r["account_id"], r["person_id"]))
        elif status == "rejected":
            await conn.execute("update crm.people set account_id = null where id = %s and account_id = %s", (r["person_id"], r["account_id"]))
    return len(rows)
