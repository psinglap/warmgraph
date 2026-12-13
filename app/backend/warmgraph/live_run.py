"""Live run: enter a URL and every agent runs in order, one after another. Each agent works from what the ones before
it found and fills one left-menu page:
  Profile (incl. what to listen for) → Competitors → Adoption → Benchmarks → Distribution → Live signals →
  Problems (patterns across the signals) → People and Companies (from the signals, enriched) → Content (blog, GitHub
  use case, then posts, for the top problem).

The map agents are market-map phases (`research.run_phase`, recorded in research.map_runs / map_phase_runs).
The agents after the map get one row each in ops.live_run_agents. One agent failing never stops the others;
with no model configured, the AI agents are marked skipped and the rule-based and public-API parts still run.

Drafts only: nothing here publishes, posts or sends.
"""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from psycopg.types.json import Jsonb

from . import research
from .content import generator
from .content import threads as th
from .content.hub import CARD_SQL, CARDS, card_of
from .content.links import topic_link
from .content.topics import sync_topics
from .db import fetch, fetch_one, scalar, tenant
from .llm import router
from .llm.router import NoModelConfigured
from .signals import engine

log = logging.getLogger(__name__)

# Run order. kind "map" = a market-map phase (key = research phase key); "live" = a step recorded here.
# ai: "yes" needs a model (skipped without one), "partly" degrades to rules/APIs, "no" never needs one.
AGENTS: list[dict[str, str]] = [
    {"key": "product", "label": "Profile", "kind": "map", "ai": "yes", "page": "profile",
     "does": "Reads the site: what it is, who buys it, claims, voice, and what to listen for (topics, tags, terms)."},
    {"key": "competitors", "label": "Competitors", "kind": "map", "ai": "yes", "page": "competitors",
     "does": "Finds competitors by group, and where each one sells."},
    {"key": "adoption", "label": "Adoption", "kind": "map", "ai": "yes", "page": "adoption",
     "does": "Market numbers, GitHub stars and momentum, downloads, growth and where engineers gather."},
    {"key": "benchmarks", "label": "Benchmarks", "kind": "map", "ai": "yes", "page": "benchmarks",
     "does": "Common benchmarks, published numbers for you and competitors, and benchmarks worth running."},
    {"key": "distribution", "label": "Distribution", "kind": "map", "ai": "yes", "page": "distribution",
     "does": "Where similar products are listed, so you can be listed there too."},
    {"key": "signals", "label": "Live signals", "kind": "live", "ai": "partly", "page": "signals",
     "does": "Scans public conversations for what the profile listens for, and drafts replies."},
    {"key": "pains", "label": "Problems", "kind": "map", "ai": "yes", "page": "problems",
     "does": "Finds the patterns in the signals: recurring problems, how many issues, and a blog and GitHub use case for each."},
    {"key": "people", "label": "People", "kind": "map", "ai": "yes", "page": "people",
     "does": "The people behind the signals: champions, advocates and buyers, with their public profiles."},
    {"key": "accounts", "label": "Companies", "kind": "map", "ai": "yes", "page": "companies",
     "does": "The companies behind the signals as target accounts: enriched, with why now and who to reach."},
    {"key": "content", "label": "Content", "kind": "live", "ai": "yes", "page": "content",
     "does": "For the top problem: the blog, the GitHub use case, then one post per channel. Drafts only."},
]
LIVE_KEYS = [a["key"] for a in AGENTS if a["kind"] == "live"]
NO_MODEL_NOTE = "Skipped: no model. Add a model key in Settings → AI."
STALE_HOURS = 3
THREAD_TOPICS = 3          # problem threads: how many top topics to search
ITEMS = 8

PROVIDERS = {"groq": "Groq", "cerebras": "Cerebras", "openrouter": "OpenRouter", "ollama": "Ollama (local)", "anthropic": "Anthropic"}


# ─────────────────────────────────────────────────────────── model in use

async def model_status(conn, ws: UUID | str) -> dict:
    """Which model the agents will use. The map uses Claude with web search when an Anthropic key exists,
    otherwise the first research route that has a key."""
    key, _ = await router._key_for(conn, "anthropic")
    if key:
        return {"configured": True, "provider": "anthropic", "model": "claude-sonnet-5-5", "label": "Claude · claude-sonnet-5-5 with web search"}
    for r in await router._routes(conn, ws, "research"):
        k, _ = await router._key_for(conn, r["provider"])
        if not k:
            continue
        model = r["model"].split("/")[-1]
        if r["provider"] == "anthropic":
            return {"configured": True, "provider": "anthropic", "model": model, "label": f"Claude · {model}"}
        return {"configured": True, "provider": r["provider"], "model": model,
                "label": f"Open model · {model} via {PROVIDERS.get(r['provider'], r['provider'])}"}
    return {"configured": False, "provider": None, "model": None, "label": None}


# ─────────────────────────────────────────────────────────── steps after the map

async def step_signals(ws: UUID | str, ctx: dict) -> dict:
    """Public conversations matching what the profile listens for, with reply drafts."""
    s = await engine.run_daily(ws)
    counts = {"looked_at": s["candidates"], "kept": s["kept"], "drafted": s["drafted"]}
    return {"counts": counts, "note": " ".join(s.get("notes") or []) or None}


async def after_problems(ws: UUID | str, ctx: dict) -> None:
    """Background plumbing once problems exist: a page per problem, and open threads on the top ones with comment
    drafts (they show in Signals). Never stops the run."""
    await sync_problem_pages(ws)
    try:
        await _problem_threads(ws, ctx)
    except Exception as e:
        log.warning("live run: problem threads failed: %s", e)


async def sync_problem_pages(ws: UUID | str) -> None:
    """Open a page for every solved or partly solved problem. Background plumbing, not an agent card."""
    try:
        async with tenant(ws) as conn:
            await sync_topics(conn, ws)
    except Exception as e:                              # never stops the run
        log.warning("live run: problem pages sync failed: %s", e)


async def _top_topics(conn, limit: int) -> list[dict]:
    return await fetch(conn, """select t.* from content.topics t left join research.pains p on p.id = t.pain_id
                                order by (t.kind <> 'problem'), array_position(array['solved','partly','not_fit']::text[], p.fit::text) nulls last,
                                         t.position nulls last, t.created_at limit %s""", (limit,))


async def _problem_threads(ws: UUID | str, ctx: dict) -> dict:
    async with tenant(ws) as conn:
        topics = await _top_topics(conn, THREAD_TOPICS)
    if not topics:
        return {"threads": 0, "drafted": 0, "notes": []}
    copied = await th.copy_live_signals(ws)
    found = drafted = 0
    notes: list[str] = []
    for t in topics:
        try:
            r = await th.backfill(ws, t["id"])
            found += r.get("new", 0)
        except Exception as e:                          # one topic failing never stops the rest
            notes.append(f"Threads for {t['title'][:40]}: search failed ({type(e).__name__}).")
    if ctx["model"]["configured"]:
        for t in topics:
            r = await th.write_drafts(ws, t["id"], limit=5)
            drafted += r.get("written", 0)
            if r.get("error"):
                notes.append("Thread comment drafts skipped: no model answered.")
                break
    return {"threads": found + copied.get("added", 0), "drafted": drafted, "notes": notes}


async def _draft_post(conn, ws, topic: dict, platform: str, asset_type: str, brief: str) -> UUID:
    """Same steps as POST /v1/posts/generate (fact sheet, playbook, model, checks), saved for review."""
    from .signals.ai import company_context

    facts = await generator.build_fact_sheet(conn, topic, brief, "")
    if not facts:
        raise ValueError("Nothing to write from yet")
    rules = await generator.playbook_for(conn, platform)
    system = generator.system_prompt(platform, rules, facts, await company_context(conn))
    prompt = f"Platform: {platform}\nProblem or use case: {topic['title']}\nBrief: {brief}\n"
    res = await router.complete(conn, ws, "long", system, prompt, schema=generator.GEN_SCHEMA, max_tokens=4000)
    links_to = next((k for k in ("blog", "code", "doc") if topic.get(f"{k}_url")), None)
    link = topic_link(topic, links_to)
    out = generator.shape_result(platform, res.data or {}, facts, link)
    notes = ("Check before approving: " + " ".join(out["issues"])) if out["issues"] else None
    return await scalar(conn, """insert into content.posts (workspace_id, title, platform, asset_type, body, status, source_kind, source_ref_id,
                                 notes, created_via, topic_id, links_to, post_link, target, fact_sheet, hooks, why)
                                 values (%s,%s,%s,%s,%s,'in_review',%s,%s,%s,'warmgraph_ai',%s,%s,%s,%s,%s,%s,'Live run') returning id""",
                        (ws, out["title"] or f"{platform} post", platform, asset_type, out["body"],
                         "pain" if topic["kind"] == "problem" else "use_case", topic["pain_id"] or topic["use_case_id"],
                         notes, topic["id"], links_to, link, out.get("target_suggestion") or None,
                         Jsonb(out["fact_sheet"]), Jsonb(out["hooks"])))


CARD_ASSET = {"blog": ("web", "blog", "A blog outline: the problem in the reader's words, what we measured, how to reproduce it."),
              "github": ("github", "code", "A README outline for a small public repo that reproduces and measures this problem.")}


async def step_content(ws: UUID | str, ctx: dict) -> dict:
    async with tenant(ws) as conn:
        topics = await fetch(conn, """select t.* from content.topics t join research.pains p on p.id = t.pain_id
                                      where t.kind = 'problem' and p.fit = 'solved' order by t.position nulls last, t.created_at limit 1""")
        topics = topics or await _top_topics(conn, 1)
        enabled = {r["card"] for r in await fetch(conn, "select card from content.platform_settings where enabled")} or {c["card"] for c in CARDS}
    if not topics:
        return {"counts": {"drafts": 0}, "note": "No solved problem yet, so nothing to write about."}
    topic = topics[0]
    async with tenant(ws) as conn:
        idea = await fetch_one(conn, "select blog_title, blog_angle, repo_name, repo_idea from research.pains where id = %s", (topic["pain_id"],)) \
            if topic.get("pain_id") else None
    made, failed = 0, []
    for c in CARDS:
        card = c["card"]
        if card == "docs" or (card not in enabled and card != "blog"):
            continue
        platform, asset_type, brief = CARD_ASSET.get(card, (c["platform"], "post", f"One {c['label']} post on this problem."))
        if idea and card == "blog" and idea["blog_title"]:
            brief = f"Blog: {idea['blog_title']}. Angle: {idea['blog_angle'] or ''} " + brief
        if idea and card == "github" and idea["repo_name"]:
            brief = f"Repo {idea['repo_name']}: {idea['repo_idea'] or ''} " + brief
        async with tenant(ws) as conn:
            exists = await scalar(conn, """select 1 from content.posts p where p.topic_id = %s and p.created_via = 'warmgraph_ai'
                                           and """ + "(" + CARD_SQL + ") = %s limit 1", (topic["id"], card))
            if exists:
                continue
            try:
                await _draft_post(conn, ws, topic, platform, asset_type, brief)
                made += 1
            except NoModelConfigured:
                raise
            except Exception as e:                      # one channel failing never stops the rest
                failed.append(f"{c['label']}: {str(e)[:80]}")
    note = f"For “{topic['title']}”." + (f" Failed: {'; '.join(failed)}" if failed else "")
    return {"counts": {"drafts": made, "failed": len(failed)}, "note": note}


STEPS: dict[str, Callable[[UUID | str, dict], Awaitable[dict]]] = {"signals": step_signals, "content": step_content}


# ─────────────────────────────────────────────────────────── orchestration

async def start(ws: UUID | str, user_id: UUID | str | None, url: str | None = None) -> tuple[UUID, bool]:
    """Create a live run (or return the one in progress). Returns (run_id, created)."""
    async with tenant(ws, user_id) as conn:
        cur = await fetch_one(conn, f"""select id from ops.live_runs where status in ('queued','running')
                                        and created_at > now() - interval '{STALE_HOURS} hours' order by created_at desc limit 1""")
        if cur:
            return cur["id"], False
        await conn.execute("""update ops.live_runs set status = 'failed', finished_at = now(), error = 'Stopped (server restarted)'
                               where status in ('queued','running')""")
        if url:
            await conn.execute("update core.workspaces set website_url = %s, domain = %s where id = %s", (url, _host(url), ws))
        site = await scalar(conn, "select website_url from core.workspaces where id = %s", (ws,))
        model = await model_status(conn, ws)
        map_run = await scalar(conn, "insert into research.map_runs (workspace_id, triggered_by) values (%s,%s) returning id",
                               (ws, user_id)) if model["configured"] else None
        run_id = await scalar(conn, """insert into ops.live_runs (workspace_id, url, map_run_id, model_label, no_model, triggered_by)
                                       values (%s,%s,%s,%s,%s,%s) returning id""",
                              (ws, site, map_run, model["label"], not model["configured"], user_id))
        for i, a in enumerate(AGENTS):
            if a["kind"] == "live":
                await conn.execute("insert into ops.live_run_agents (workspace_id, run_id, agent, position) values (%s,%s,%s,%s)",
                                   (ws, run_id, a["key"], i))
    return run_id, True


def _host(url: str) -> str:
    from urllib.parse import urlparse
    return urlparse(url if "://" in url else "https://" + url).netloc.lower().removeprefix("www.")


async def _set_agent(ws, run_id, agent: str, **fields: Any) -> None:
    sets = ", ".join(f"{k} = %s" for k in fields)
    vals = [Jsonb(v) if k == "counts" else v for k, v in fields.items()]
    async with tenant(ws) as conn:
        await conn.execute(f"update ops.live_run_agents set {sets} where run_id = %s and agent = %s", (*vals, run_id, agent))


async def run_live(ws: UUID | str, run_id: UUID) -> None:
    """Every agent in order, one after another. Background task; never raises."""
    try:
        async with tenant(ws) as conn:
            run = await fetch_one(conn, "select * from ops.live_runs where id = %s", (run_id,))
            await conn.execute("update ops.live_runs set status = 'running', started_at = now() where id = %s", (run_id,))
            model = await model_status(conn, ws)
        ctx = {"run_id": run_id, "model": model if not run["no_model"] else {**model, "configured": False}}
        map_run = run["map_run_id"]
        map_status, map_stopped = "done", False
        if map_run:
            await research.open_map(ws, map_run)
        for a in AGENTS:
            key = a["key"]
            if a["kind"] == "map":
                if not map_run or map_stopped:          # latest() shows these as skipped
                    continue
                try:
                    await research.run_phase(ws, map_run, key)
                except Exception as e:                  # run_phase records the failure on its own row
                    log.warning("live run %s: %s failed: %s", run_id, key, e)
                    map_status = "failed"
                    map_stopped = isinstance(e, NoModelConfigured)
                if key == "pains":
                    await after_problems(ws, ctx)
                continue
            if a["ai"] == "yes" and not ctx["model"]["configured"]:
                await _set_agent(ws, run_id, key, status="skipped", note=NO_MODEL_NOTE, finished_at=datetime.now(UTC))
                continue
            await _set_agent(ws, run_id, key, status="running", started_at=datetime.now(UTC))
            try:
                r = await STEPS[key](ws, ctx)
                await _set_agent(ws, run_id, key, status="done", counts=r.get("counts") or {}, note=r.get("note"),
                                 finished_at=datetime.now(UTC))
            except NoModelConfigured:
                await _set_agent(ws, run_id, key, status="skipped", note=NO_MODEL_NOTE, finished_at=datetime.now(UTC))
            except Exception as e:                      # one agent failing never stops the others
                log.warning("live run %s: %s failed: %s", run_id, key, e)
                await _set_agent(ws, run_id, key, status="failed", error=f"{type(e).__name__}: {str(e)[:300]}",
                                 finished_at=datetime.now(UTC))
        if map_run:
            await research.close_map(ws, map_run, map_status)
        async with tenant(ws) as conn:
            await conn.execute("update ops.live_runs set status = 'done', finished_at = now() where id = %s", (run_id,))
    except Exception as e:
        log.exception("live run %s crashed", run_id)
        async with tenant(ws) as conn:
            await conn.execute("update ops.live_runs set status = 'failed', finished_at = now(), error = %s where id = %s",
                               (str(e)[:500], run_id))
            await conn.execute("""update ops.live_run_agents set status = 'failed', error = 'Run stopped', finished_at = now()
                                  where run_id = %s and status in ('waiting','running')""", (run_id,))


# ─────────────────────────────────────────────────────────── what each agent created

PLATFORM_LABELS = {"x": "X", "linkedin": "LinkedIn", "reddit": "Reddit", "hacker_news": "Hacker News", "stack_overflow": "Stack Overflow",
                   "github": "GitHub", "devto": "dev.to", "hashnode": "Hashnode", "youtube": "YouTube", "web": "Web", "rss": "RSS"}
CARD_LABELS = {c["card"]: c["label"] for c in CARDS}
FIT = {"solved": "solved", "partly": "partly solved", "not_fit": "not solved"}


def _item(kind: str, title: str | None, meta: str | None, href: str, at: Any, id_: Any) -> dict:
    return {"id": str(id_), "kind": kind, "title": (title or "").strip()[:120] or "Untitled", "meta": meta or None, "href": href, "at": at}


def _join(*parts: Any) -> str | None:
    s = " · ".join(str(p) for p in parts if p not in (None, "", []))
    return s or None


async def _items(conn, agent: str, since: datetime) -> list[dict]:
    q = lambda sql: fetch(conn, sql, (since, ITEMS))
    if agent == "product":
        rows = await q("select id, text, number, created_at at from company.claims where created_at >= %s order by created_at desc limit %s")
        out = [_item("Claim", r["text"], r["number"], "/profile", r["at"], r["id"]) for r in rows]
        p = await fetch_one(conn, "select workspace_id, one_liner, category, updated_at from company.profiles where updated_at >= %s", (since,))
        if p:
            out.insert(0, _item("Profile", p["one_liner"] or p["category"], p["category"], "/profile", p["updated_at"], p["workspace_id"]))
        return out[:ITEMS]
    if agent == "competitors":
        rows = await q('select id, name, "group"::text g, updated_at at from company.competitors where updated_at >= %s order by updated_at desc limit %s')
        return [_item("Competitor", r["name"], r["g"], "/competitors", r["at"], r["id"]) for r in rows]
    if agent == "adoption":
        rows = await q("""select a.id, coalesce(a.subject, c.name) s, a.metric, a.value, a.label::text label, a.created_at at
                          from research.adoption_metrics a left join company.competitors c on c.id = a.competitor_id where a.created_at >= %s order by a.created_at desc limit %s""")
        return [_item("Adoption", r["s"], _join(r["metric"], r["value"], r["label"]), "/adoption", r["at"], r["id"]) for r in rows]
    if agent == "pains":
        rows = await q("""select p.id, p.name, p.fit::text fit, p.updated_at at, (select count(*) from research.pain_exemplars e where e.pain_id = p.id) n
                          from research.pains p where p.updated_at >= %s order by p.updated_at desc limit %s""")
        return [_item("Problem", r["name"], _join(f"{r['n']} issues" if r["n"] else None, FIT.get(r["fit"], r["fit"])),
                      f"/problems/{r['id']}", r["at"], r["id"]) for r in rows]
    if agent == "benchmarks":
        rows = await q("""select b.id, coalesce(b.vendor, c.name, 'Benchmark') v, m.name metric, b.value_low, b.value_high,
                          coalesce(b.unit, m.unit) unit, b.label::text label, b.created_at at
                          from research.benchmarks b left join research.decision_metrics m on m.id = b.metric_id
                          left join company.competitors c on c.id = b.competitor_id
                          where b.created_at >= %s order by b.created_at desc limit %s""")
        return [_item("Benchmark", r["v"], _join(r["metric"], _range(r["value_low"], r["value_high"], r["unit"]), r["label"]),
                      "/benchmarks", r["at"], r["id"]) for r in rows]
    if agent == "use_cases":
        rows = await q("select id, name, tier::text tier, updated_at at from research.use_cases where updated_at >= %s order by updated_at desc limit %s")
        return [_item("Use case", r["name"], (r["tier"] or "").replace("_", " "), f"/problems/{r['id']}", r["at"], r["id"]) for r in rows]
    if agent == "people":
        rows = await q("""select id, coalesce(nullif(full_name,''), '@' || github_login, '@' || x_handle) n, person_type::text t, company_name,
                          greatest(created_at, updated_at) at from crm.people where greatest(created_at, updated_at) >= %s order by at desc limit %s""")
        return [_item("Person", r["n"], _join(r["t"], r["company_name"]), "/people", r["at"], r["id"]) for r in rows]
    if agent == "accounts":
        rows = await q("""select id, name, priority, coalesce(nullif(workload,''), left(stack_text, 40)) w, greatest(created_at, updated_at) at
                          from crm.accounts where greatest(created_at, updated_at) >= %s order by at desc limit %s""")
        return [_item("Company", r["name"], _join(f"P{r['priority']}" if r["priority"] is not None else None, r["w"]),
                      f"/accounts/{r['id']}", r["at"], r["id"]) for r in rows]
    if agent == "distribution":
        rows = await q("""select id, name, platform::text platform, family::text family, greatest(created_at, updated_at) at
                          from research.distribution_channels where greatest(created_at, updated_at) >= %s order by at desc limit %s""")
        return [_item("Channel", r["name"], _join(PLATFORM_LABELS.get(r["platform"] or "", r["platform"]), r["family"]), "/distribution", r["at"], r["id"]) for r in rows]
    if agent == "signals":
        rows = await q("""select s.id, s.platform::text platform, s.title, s.relevance::text rel, s.created_at at,
                          exists (select 1 from engage.messages m where m.signal_id = s.id) drafted
                          from signals.signals s where s.created_at >= %s order by s.created_at desc limit %s""")
        out = [_item(f"Signal · {PLATFORM_LABELS.get(r['platform'], r['platform'])}", r["title"],
                     "draft ready" if r["drafted"] else (f"{r['rel']} fit" if r["rel"] else None), "/signals", r["at"], r["id"]) for r in rows]
        rows = await q("""select id, platform::text platform, title, place, draft_comment is not null drafted, updated_at at
                          from content.threads where updated_at >= %s order by updated_at desc limit %s""")
        out += [_item(f"Thread · {PLATFORM_LABELS.get(r['platform'], r['platform'])}", r["title"],
                      _join(r["place"], "comment drafted" if r["drafted"] else None), f"/content/{card_of(r['platform'])}", r["at"], r["id"])
                for r in rows]
        return sorted(out, key=lambda i: i["at"], reverse=True)[:ITEMS]
    if agent == "content":
        rows = await q(f"""select p.id, p.title, p.status::text status, {CARD_SQL} card, p.created_at at from content.posts p
                           where p.created_at >= %s and p.created_via = 'warmgraph_ai' order by p.created_at desc limit %s""")
        return [_item(f"Draft · {CARD_LABELS.get(r['card'], r['card'])}", r["title"], (r["status"] or "").replace("_", " "),
                      f"/content/{r['card']}", r["at"], r["id"]) for r in rows]
    return []


def _range(lo: Any, hi: Any, unit: str | None) -> str | None:
    if lo is None and hi is None:
        return None
    v = f"{_n(lo)}" if hi in (None, lo) else f"{_n(lo)}–{_n(hi)}"
    return f"{v} {unit}".strip() if unit else v


def _n(v: Any) -> str:
    try:
        f = float(v)
        return f"{f:g}"
    except (TypeError, ValueError):
        return str(v)


MAP_STATUS = {"queued": "waiting", "running": "running", "done": "done", "failed": "failed", "cancelled": "skipped"}


async def latest(ws: UUID | str) -> dict:
    """The newest run with every agent's status, counts and the newest items it created."""
    async with tenant(ws) as conn:
        model = await model_status(conn, ws)
        site = await scalar(conn, "select website_url from core.workspaces where id = %s", (ws,))
        run = await fetch_one(conn, """select id, url, status, map_run_id, model_label, no_model, error, started_at, finished_at, created_at
                                       from ops.live_runs order by created_at desc limit 1""")
        now = await scalar(conn, "select now()")
        if run and run["status"] in ("queued", "running") and (now - run["created_at"]).total_seconds() > STALE_HOURS * 3600:
            run["status"], run["error"] = "failed", "Stopped (server restarted)"
        phases = {r["phase_key"]: r for r in await fetch(conn, """select phase_key, status::text status, counts, searches_used, error, gaps_note,
                                                                     started_at, finished_at from research.map_phase_runs where run_id = %s""",
                                                           (run["map_run_id"],))} if run and run["map_run_id"] else {}
        map_status = await scalar(conn, "select status::text from research.map_runs where id = %s", (run["map_run_id"],)) if run and run["map_run_id"] else None
        rows = {r["agent"]: r for r in await fetch(conn, "select * from ops.live_run_agents where run_id = %s", (run["id"],))} if run else {}
        run_over = bool(run) and run["status"] in ("done", "failed")
        agents = []
        for a in AGENTS:
            out: dict[str, Any] = {"key": a["key"], "label": a["label"], "kind": a["kind"], "ai": a["ai"], "does": a["does"], "page": a["page"],
                                   "status": "waiting", "counts": {}, "note": None, "error": None, "started_at": None, "finished_at": None,
                                   "elapsed_s": None, "items": []}
            if run and a["kind"] == "map":
                p = phases.get(a["key"])
                if p:
                    counts = {k: v for k, v in (p["counts"] or {}).items() if k in ("saved", "api_calls")}
                    if p["searches_used"]:
                        counts["searches"] = p["searches_used"]
                    out.update(status=MAP_STATUS.get(p["status"], p["status"]), counts=counts, error=p["error"],
                               note=(p["counts"] or {}).get("headline"), started_at=p["started_at"], finished_at=p["finished_at"])
                elif run["no_model"]:
                    out.update(status="skipped", note=NO_MODEL_NOTE)
                elif run_over or map_status in ("done", "failed"):
                    out.update(status="skipped", note="Skipped: the map stopped before this step (no model answered).")
            elif run:
                r = rows.get(a["key"])
                if r:
                    out.update(status=r["status"], counts=r["counts"] or {}, note=r["note"], error=r["error"],
                               started_at=r["started_at"], finished_at=r["finished_at"])
            if run_over and out["status"] in ("waiting", "running"):
                out["status"] = "failed" if run["status"] == "failed" else "skipped"
            if out["started_at"]:
                out["elapsed_s"] = int(((out["finished_at"] or now) - out["started_at"]).total_seconds())
                out["items"] = await _items(conn, a["key"], out["started_at"])
            agents.append(out)
    return {"run": run, "model": model, "website_url": site, "agents": agents, "server_now": now}


PAGE_COUNTS = {
    "profile": "select count(*)::int from company.claims",
    "competitors": "select count(*)::int from company.competitors",
    "adoption": "select count(distinct coalesce(subject, competitor_id::text))::int from research.adoption_metrics",
    "problems": "select count(*)::int from research.pains",
    "benchmarks": "select count(*)::int from research.benchmarks",
    "people": "select count(*)::int from crm.people",
    "companies": "select count(*)::int from crm.accounts",
    "distribution": "select count(*)::int from research.distribution_channels",
}
PAGE_FRESH_MIN = 15        # after a run ends, the menu shows each page's result this long


def _page_status(statuses: list[str]) -> str:
    if "running" in statuses:
        return "running"
    if all(s in ("done", "failed", "skipped") for s in statuses):
        return "done" if "done" in statuses else statuses[0]
    return "running" if "done" in statuses else "waiting"


async def menu_counts(ws: UUID | str) -> dict:
    """Left-menu badges: new signals, drafts in review per content channel, whether a run is going, and while a run is
    going (or just finished) each page's state: waiting → running → done with how many items it now holds."""
    async with tenant(ws) as conn:
        new = await scalar(conn, """select count(*)::int from signals.signals where status = 'new' and kind <> 'account_event'
                                    and (expires_at is null or expires_at > now())""")
        review = {r["card"]: r["n"] for r in await fetch(conn, f"""select {CARD_SQL} card, count(*)::int n from content.posts p
                                                                 where p.status = 'in_review' group by 1""")}
        running = bool(await scalar(conn, f"""select 1 from ops.live_runs where status in ('queued','running')
                                              and created_at > now() - interval '{STALE_HOURS} hours' limit 1"""))
        recent = running or bool(await scalar(conn, f"""select 1 from ops.live_runs where finished_at > now() - interval '{PAGE_FRESH_MIN} minutes'
                                                         limit 1"""))
    pages: dict[str, dict] = {}
    if recent:
        state = await latest(ws)
        by_page: dict[str, list[str]] = {}
        for a in state["agents"]:
            by_page.setdefault(a["page"], []).append(a["status"])
        async with tenant(ws) as conn:
            for page, st in by_page.items():
                status = _page_status(st)
                n = int(await scalar(conn, PAGE_COUNTS[page]) or 0) if page in PAGE_COUNTS and status == "done" else None
                pages[page] = {"status": status, "n": n}
    return {"signals_new": new or 0, "in_review": review, "run_active": running, "pages": pages}
