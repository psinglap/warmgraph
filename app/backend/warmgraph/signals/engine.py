"""The daily signals run for one workspace.

load tags -> fetch every platform -> drop known links -> match phrases -> traction rules -> model gate
-> keep the best (max 5 per platform) -> save signals -> draft replies -> housekeeping -> run summary.

When no model is available, or the workspace writes drafts with its own Claude (generation_mode =
'my_claude'), kept signals are saved without drafts and appear in the MCP `get_pending_work` queue.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import re
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from uuid import UUID

from ..config import settings
from ..crypto import unseal
from ..db import fetch, fetch_one, scalar, tenant
from ..llm.router import NoModelConfigured
from . import adapters
from .adapters import Candidate, FetchResult
from .ai import draft_reply, gate
from .matching import Match, Tag, Terms, match, passes_traction

log = logging.getLogger(__name__)
MAX_PER_PLATFORM = 5
ADAPTER_TIMEOUT_S = 240          # one slow source never holds up the run
EXPIRE_DAYS = 3
PLATFORM_ACTION = {"stack_overflow": "so_answer", "reddit": "reddit_comment", "hacker_news": "hn_comment",
                   "github": "github_comment", "devto": "devto_comment", "youtube": "youtube_comment",
                   "x": "x_reply", "linkedin": "linkedin_comment"}


def link_hash(link: str) -> str:
    return hashlib.md5(link.rstrip("/").lower().encode()).hexdigest()


async def load_tags(conn) -> list[Tag]:
    rows = await fetch(conn, """
        select t.id::text, t.name, t."group"::text as grp, t.priority::text, t.honest_only, a.url as asset_url,
          coalesce((select array_agg(phrase) from signals.tag_phrases p where p.tag_id = t.id), '{}') as phrases,
          coalesce((select array_agg(lower(term)) from signals.tag_excludes e where e.tag_id = t.id), '{}') as excludes,
          coalesce((select array_agg(platform::text) from signals.tag_platforms x where x.tag_id = t.id), '{}') as platforms,
          coalesce((select array_agg(term) from signals.tag_context_terms ct
                    where ct.tag_id = t.id and ct.kind = 'audience'), '{}') as audience,
          coalesce((select array_agg(term) from signals.tag_context_terms ct
                    where ct.tag_id = t.id and ct.kind = 'context'), '{}') as context
        from signals.tags t left join company.assets a on a.id = t.asset_id and a.is_live
        where t.active""")
    return [Tag(r["id"], r["name"], r["grp"], r["priority"], r["honest_only"], list(r["phrases"]),
                list(r["excludes"]), set(r["platforms"]), r["asset_url"], list(r["audience"]), list(r["context"]))
            for r in rows]


MAX_EXTRA_TOPICS = 10            # per platform, so tag-derived topics never blow the free API quota


def _slug(term: str, platform: str) -> str:
    t = re.sub(r"[^a-z0-9.+# -]", "", term.strip().lower())
    # Stack Overflow tags use hyphens ("event-driven"); dev.to tags are letters and digits only ("eventdriven").
    return re.sub(r"[\s-]+", "-", t).strip("-") if platform == "stack_overflow" else re.sub(r"[^a-z0-9]", "", t)


def platform_topics(platform: str, fixed: list[str], tags: list[Tag]) -> list[str]:
    """Stack Overflow and dev.to are pulled by topic, not text. The workspace's fixed topic list is used, plus
    the audience/context words of every active tag that has its own words and is ticked for the platform
    (adjacent-market groups), so a new group is searched there too without editing the list by hand."""
    out = list(dict.fromkeys(t.strip().lower() for t in fixed if t.strip()))
    extra: list[str] = []
    for t in tags:
        if platform not in t.platforms or not t.own_terms:
            continue
        for w in t.audience + t.context:
            s = _slug(w, platform)
            if len(s) >= 2 and s not in out and s not in extra:
                extra.append(s)
    return out + extra[:MAX_EXTRA_TOPICS]


def browser_queries(platform: str, tags: list[Tag], per_query: int = 6) -> list[list[str]]:
    """X and LinkedIn searches, built from the phrases of every active tag ticked for the platform, in every
    group (adjacent markets included). Phrases are chunked per group so each group gets its own searches."""
    by_group: dict[str, list[str]] = defaultdict(list)
    for t in tags:
        if platform in t.platforms:
            by_group[t.group] += t.phrases
    out: list[list[str]] = []
    for group in sorted(by_group):
        phrases = sorted({p.strip() for p in by_group[group] if p.strip()})
        out += [phrases[i:i + per_query] for i in range(0, len(phrases), per_query)]
    return out


async def _youtube_key(conn) -> str:
    row = await fetch_one(conn, """select secret_encrypted from integrations.connections
                                   where provider = 'youtube' and status = 'active' order by updated_at desc limit 1""")
    return (unseal(row["secret_encrypted"]).get("api_key", "") if row else "") or settings().youtube_api_key


async def fetch_all(conn, tags: list[Tag]) -> list[FetchResult]:
    by_platform: dict[str, list[Tag]] = defaultdict(list)
    for t in tags:
        for p in t.platforms:
            by_platform[p].append(t)
    topics = defaultdict(list)
    for r in await fetch(conn, "select platform::text, topic from signals.platform_topics"):
        topics[r["platform"]].append(r["topic"])
    feeds = [r["url_or_handle"] for r in await fetch(
        conn, "select url_or_handle from signals.watch_targets where platform = 'rss' and active")]

    jobs: list = []
    names: list[str] = []

    def add(name, coro):
        names.append(name)
        jobs.append(coro)

    if by_platform.get("hacker_news"):
        add("hacker_news", adapters.hacker_news(sorted({p for t in by_platform["hacker_news"] for p in t.phrases})))
    if by_platform.get("reddit"):
        add("reddit", adapters.reddit([t.phrases for t in by_platform["reddit"]], topics.get("reddit", [])))
    so_topics = platform_topics("stack_overflow", topics.get("stack_overflow", []), tags)
    if by_platform.get("stack_overflow") and so_topics:
        add("stack_overflow", adapters.stack_overflow(so_topics))
    if by_platform.get("github"):
        add("github", adapters.github([t.phrases for t in by_platform["github"]]))
    devto_topics = platform_topics("devto", topics.get("devto", []), tags)
    if by_platform.get("devto") and devto_topics:
        add("devto", adapters.devto(devto_topics))
    if by_platform.get("youtube"):
        groups: dict[str, list[str]] = defaultdict(list)
        for t in by_platform["youtube"]:
            groups[t.group] += t.phrases
        add("youtube", adapters.youtube(groups, await _youtube_key(conn)))
    if feeds:
        add("rss", adapters.rss(feeds))
    results = await asyncio.gather(*(asyncio.wait_for(j, ADAPTER_TIMEOUT_S) for j in jobs), return_exceptions=True)
    out = []
    for name, r in zip(names, results):
        if isinstance(r, asyncio.TimeoutError):
            out.append(FetchResult(name, [], f"{name}: took longer than {ADAPTER_TIMEOUT_S}s, skipped this run"))
        elif isinstance(r, BaseException):
            log.error("adapter %s crashed: %r", name, r)
            out.append(FetchResult(name, [], f"{name}: {r!r}"[:300]))
        else:
            out.append(r)
    return out


async def run_daily(workspace_id: UUID | str, prefetched: list[FetchResult] | None = None) -> dict:
    """Run one signals scan for a workspace. Returns the run summary.

    `prefetched` lets other fetchers (the browser extension's X / LinkedIn searches) push their finds
    through the same matching, quality gate, drafting and housekeeping."""
    async with tenant(workspace_id) as conn:
        run_id = await scalar(conn, "insert into signals.runs (workspace_id) values (%s) returning id", (workspace_id,))
        ws = await fetch_one(conn, "select generation_mode::text from core.workspaces where id = %s", (workspace_id,))
        tags = await load_tags(conn)
        terms = Terms(
            strong=[r["term"] for r in await fetch(conn, "select term from signals.category_terms where strength = 'strong'")],
            context=[r["term"] for r in await fetch(conn, "select term from signals.category_terms where strength = 'context'")])
        traction = {r["platform"]: r for r in await fetch(conn, "select platform::text, * from signals.traction_rules")}
        us_tag_names = {t.name for t in tags if t.group == "us"}

    # Fetching happens outside the transaction (it can take minutes).
    if prefetched is not None:
        results = prefetched
    else:
        async with tenant(workspace_id) as conn:
            results = await fetch_all(conn, [t for t in tags if t.group])
        async with tenant(workspace_id) as conn:
            await queue_browser_searches(conn, workspace_id, tags)

    async with tenant(workspace_id) as conn:
        all_cands = [c for r in results for c in r.candidates if c.link]
        hashes = list({link_hash(c.link) for c in all_cands})
        known = {r["link_hash"] for r in await fetch(
            conn, "select link_hash from signals.signals where link_hash = any(%s)", (hashes,))} if hashes else set()

        seen: set[str] = set()
        matched: list[tuple[Candidate, list[Match]]] = []
        rejected: list[tuple[Candidate, str]] = []
        for c in all_cands:
            h = link_hash(c.link)
            if h in known or h in seen:
                continue
            seen.add(h)
            if c.platform == "rss":                    # competitor blog posts are watch items, not inbox cards
                continue
            hits = match(c, tags, terms)
            if not hits:
                continue
            mentions_us = any(m.tag.name in us_tag_names for m in hits)
            ok, why = passes_traction(c, traction.get(c.platform), mentions_us)
            if ok:
                matched.append((c, hits))
            else:
                rejected.append((c, why))

        # Model gate (falls back to rules-only when no model is available)
        gate_items = [{"i": i, "platform": c.platform, "title": c.title, "text": c.text[:500], "engagement": c.engagement,
                       "tags": [m.tag.name for m in hits], "honest_only": any(m.tag.honest_only for m in hits)}
                      for i, (c, hits) in enumerate(matched)]
        verdicts: dict[int, dict] = {}
        model_note = None
        if gate_items:
            try:
                for v in await gate(conn, workspace_id, gate_items):
                    verdicts[v["i"]] = v
            except NoModelConfigured as e:
                model_note = f"no model available, kept on rules only ({e})"

        kept: list[tuple[Candidate, list[Match], dict]] = []
        for i, (c, hits) in enumerate(matched):
            v = verdicts.get(i)
            if v is None:
                pri = "high" if any(m.tag.group == "us" or m.tag.priority == "high" for m in hits) else "medium"
                v = {"keep": True, "relevance": pri, "suggested_action": "answer" if c.platform == "stack_overflow" else "reply",
                     "why": f"Matched “{hits[0].phrase}” ({hits[0].tag.name})", "summary": c.title[:140], "reject_reason": ""}
            if any(m.tag.group == "us" for m in hits):
                v["keep"], v["relevance"] = True, "high"
            if v["keep"] and v["relevance"] in ("high", "medium"):
                kept.append((c, hits, v))
            else:
                rejected.append((c, v.get("reject_reason") or "low relevance"))

        per_platform: dict[str, int] = defaultdict(int)
        kept.sort(key=lambda k: (k[2]["relevance"] != "high", -((k[0].score or 0) + (k[0].comments or 0) * 2)))
        saved: list[dict] = []
        for c, hits, v in kept:
            if per_platform[c.platform] >= MAX_PER_PLATFORM:
                rejected.append((c, "platform cap reached"))
                continue
            per_platform[c.platform] += 1
            person = await fetch_one(conn, """select id, account_id from crm.people
                                              where lower(github_login) = lower(%s) or lower(x_handle) = lower(%s) limit 1""",
                                     (c.author or "", c.author or ""))
            row = await fetch_one(conn, """
                insert into signals.signals (workspace_id, kind, platform, title, excerpt, link, author_name, author_handle,
                  score, comments, views, engagement_text, posted_at, relevance, why, suggested_action, run_id,
                  person_id, account_id, expires_at)
                values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now() + interval '3 days')
                on conflict (workspace_id, link_hash) do nothing
                returning id, platform::text, title, excerpt, author_name""",
                (workspace_id, "reply_to_us" if any(m.tag.group == "us" for m in hits) else "conversation",
                 c.platform, v.get("summary") or c.title, c.text[:1500], c.link, c.author, c.author,
                 c.score, c.comments, c.views, c.engagement, c.posted_at, v["relevance"], v["why"],
                 v["suggested_action"], run_id, person and person["id"], person and person["account_id"]))
            if not row:
                continue
            for m in hits:
                await conn.execute("""insert into signals.signal_tags (workspace_id, signal_id, tag_id, matched_phrase)
                                      values (%s,%s,%s,%s) on conflict do nothing""", (workspace_id, row["id"], m.tag.id, m.phrase))
            if person and person["account_id"]:
                await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, summary, url, ref_table, ref_id)
                                      values (%s,%s,%s,'signal',coalesce(%s, now()),%s,%s,'signals.signals',%s)""",
                                   (workspace_id, person["account_id"], person["id"], c.posted_at, row["title"], c.link, row["id"]))
            row["tag_names"] = ", ".join(m.tag.name for m in hits)
            row["honest_only"] = any(m.tag.honest_only for m in hits)
            row["our_link"] = next((m.tag.asset_url for m in hits if m.tag.asset_url), None)
            saved.append(row)

        for c, reason in rejected:
            await conn.execute("""insert into signals.candidates (workspace_id, run_id, platform, link, gate, reject_reason)
                                  values (%s,%s,%s,%s,'rejected',%s)""", (workspace_id, run_id, c.platform, c.link, reason[:200]))

        by_source = defaultdict(lambda: {"candidates": 0, "kept": 0, "error": None})
        for r in results:
            by_source[r.platform]["candidates"] += len(r.candidates)
            by_source[r.platform]["error"] = r.error or by_source[r.platform]["error"]
        for p, n in per_platform.items():
            by_source[p]["kept"] = n
        for p, s in by_source.items():
            await conn.execute("""insert into signals.run_sources (workspace_id, run_id, platform, status, candidates, kept, error)
                                  values (%s,%s,%s,%s,%s,%s,%s) on conflict do nothing""",
                               (workspace_id, run_id, p, "failed" if s["error"] and not s["candidates"] else "ok",
                                s["candidates"], s["kept"], s["error"]))

    from ..signal_accounts import after_save; await after_save(workspace_id, saved)  # noqa: E702 - authors -> people/companies
    # Drafts: one transaction per draft so a model failure never loses saved signals.
    drafted = 0
    draft_note = None
    if ws and ws["generation_mode"] == "warmgraph":
        for s in saved:
            async with tenant(workspace_id) as conn:
                try:
                    body, model = await draft_reply(conn, workspace_id, s, s["honest_only"], s["our_link"])
                except NoModelConfigured as e:
                    draft_note = f"drafts skipped: {e}"
                    break
                await conn.execute("""insert into engage.messages (workspace_id, purpose, channel, signal_id, body, model, created_via)
                                      values (%s,'signal_reply',%s,%s,%s,%s,'warmgraph_ai')""",
                                   (workspace_id, PLATFORM_ACTION.get(s["platform"], "x_reply"), s["id"], body, model))
                await conn.execute("update signals.signals set status = 'drafted' where id = %s and status = 'new'", (s["id"],))
                drafted += 1

    async with tenant(workspace_id) as conn:
        expired = await housekeeping(conn)
        summary = {
            "run_id": str(run_id), "tags": len(tags), "phrases": sum(len(t.phrases) for t in tags),
            "candidates": len(all_cands), "kept": len(saved), "rejected": len(rejected), "drafted": drafted,
            "expired": expired, "errors": [r.error for r in results if r.error],
            "notes": [n for n in (model_note, draft_note) if n],
        }
        await conn.execute("""update signals.runs set finished_at = now(), status = 'done', tags_searched = %s,
                              phrases_searched = %s, candidates = %s, kept = %s, rejected = %s where id = %s""",
                           (summary["tags"], summary["phrases"], summary["candidates"], summary["kept"], summary["rejected"], run_id))
    return summary


async def housekeeping(conn) -> int:
    """Stamp engaged dates; expire signals nobody picked up within 3 days (drafted ones are kept)."""
    await conn.execute("update signals.signals set engaged_on = current_date where status = 'engaged' and engaged_on is null")
    cur = await conn.execute(
        "update signals.signals set status = 'skipped' where status = 'new' and found_at < now() - interval '3 days'")
    return cur.rowcount or 0


async def queue_browser_searches(conn, workspace_id, tags: list[Tag]) -> int:
    """X and LinkedIn have no free keyword search API: queue searches for the workspace's browser extension.
    Skipped when no extension has checked in during the last 3 days."""
    device = await fetch_one(conn, "select id from integrations.devices where last_heartbeat_at > now() - interval '3 days' limit 1")
    if not device:
        return 0
    n = 0
    luma = await fetch_one(conn, "select 1 from integrations.devices where luma_ok and last_heartbeat_at > now() - interval '3 days' limit 1")
    if luma:
        await conn.execute("insert into integrations.browser_tasks (workspace_id, kind, payload) values (%s,'luma_sync','{}')", (workspace_id,))
        n += 1
    for platform, kind in (("x", "x_search"), ("linkedin", "linkedin_search")):
        for chunk in browser_queries(platform, tags):
            await conn.execute("""insert into integrations.browser_tasks (workspace_id, kind, payload) values (%s,%s,%s)""",
                               (workspace_id, kind, json.dumps({"phrases": chunk, "since_hours": 24})))
            n += 1
    return n
