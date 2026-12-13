"""Sign-in exchange, workspaces, onboarding, Today, market map, settings, connections, keys, usage."""

from __future__ import annotations

import re
from typing import Literal
from urllib.parse import urlparse
from uuid import UUID

import httpx
from fastapi import APIRouter, BackgroundTasks, Header, HTTPException
from pydantic import BaseModel

from ... import digests, research
from ...auth import Context, Ctx, current_user, issue, new_api_key
from ...config import settings
from ...crypto import hash_token, seal
from ...db import fetch, fetch_one, owner, scalar, tenant
from ...defaults import seed_workspace
from fastapi import Depends

router = APIRouter()


# ─────────────────────────────────────────────────────────── auth + workspaces

class SessionIn(BaseModel):
    email: str
    name: str | None = None
    avatar_url: str | None = None
    google_access_token: str | None = None
    google_refresh_token: str | None = None
    google_scopes: list[str] = []


@router.post("/auth/session", tags=["auth"])
async def session(body: SessionIn, x_internal_secret: str = Header(default="")):
    """Called by the web server after Google sign-in. Returns an API token and the user's workspaces."""
    if x_internal_secret != settings().internal_secret:
        raise HTTPException(403, "Forbidden")
    async with owner() as conn:
        user = await fetch_one(conn, """insert into core.users (email, name, avatar_url) values (lower(%s),%s,%s)
                                        on conflict (email) do update set name = coalesce(excluded.name, core.users.name),
                                        avatar_url = coalesce(excluded.avatar_url, core.users.avatar_url) returning id, email, name""",
                               (body.email, body.name, body.avatar_url))
        workspaces = await fetch(conn, """select w.id, w.name, w.slug, w.onboarded_at, m.role::text from core.workspaces w
                                          join core.workspace_members m on m.workspace_id = w.id where m.user_id = %s order by w.created_at""", (user["id"],))
        if body.google_access_token and any("gmail" in s for s in body.google_scopes):
            for w in workspaces:
                await conn.execute("""insert into integrations.connections (workspace_id, provider, label, external_account_id, scopes, secret_encrypted, connected_by)
                                      values (%s,'gmail',%s,%s,%s,%s,%s) on conflict (workspace_id, provider, external_account_id)
                                      do update set secret_encrypted = excluded.secret_encrypted, status = 'active', scopes = excluded.scopes""",
                                   (w["id"], body.email, body.email, body.google_scopes,
                                    seal({"access_token": body.google_access_token, "refresh_token": body.google_refresh_token}), user["id"]))
    return {"token": issue(str(user["id"]), user["email"]), "user": user, "workspaces": workspaces}


@router.get("/me", tags=["auth"])
async def me(user: dict = Depends(current_user)):
    async with owner() as conn:
        u = await fetch_one(conn, "select id, email, name, avatar_url from core.users where id = %s", (user["id"],))
        ws = await fetch(conn, """select w.id, w.name, w.slug, w.website_url, w.onboarded_at, w.edition::text, m.role::text
                                  from core.workspaces w join core.workspace_members m on m.workspace_id = w.id
                                  where m.user_id = %s order by w.created_at""", (user["id"],))
    return {"user": u, "workspaces": ws}


class WorkspaceIn(BaseModel):
    website_url: str
    name: str | None = None


def _domain(url: str) -> str:
    host = urlparse(url if "://" in url else "https://" + url).netloc.lower()
    return host.removeprefix("www.")


@router.post("/workspaces", tags=["workspaces"])
async def create_workspace(body: WorkspaceIn, user: dict = Depends(current_user)):
    domain = _domain(body.website_url)
    if not domain or "." not in domain:
        raise HTTPException(400, "Enter your company website, e.g. acme.com")
    name = body.name or domain.split(".")[0].replace("-", " ").title()
    slug = re.sub(r"[^a-z0-9]+", "-", domain).strip("-")
    async with owner() as conn:
        n = await scalar(conn, "select count(*) from core.workspaces where slug like %s", (slug + "%",))
        ws = await fetch_one(conn, """insert into core.workspaces (name, slug, website_url, domain) values (%s,%s,%s,%s) returning id, name, slug""",
                             (name, slug + (f"-{n + 1}" if n else ""), "https://" + domain, domain))
        await conn.execute("insert into core.workspace_members (workspace_id, user_id, role) values (%s,%s,'owner')", (ws["id"], user["id"]))
    async with tenant(ws["id"], user["id"]) as conn:
        await seed_workspace(conn, ws["id"])
    return ws


# ─────────────────────────────────────────────────────────── onboarding

class OnboardIn(BaseModel):
    one_liner: str | None = None
    category: str | None = None
    competitors: list[str] = []
    keywords: list[str] = []
    build_map: bool = True


@router.get("/onboarding/preview", tags=["onboarding"])
async def onboarding_preview(c: Ctx = Context):
    """What we can tell from the homepage alone (no AI): title and description, to pre-fill step 2."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        w = await fetch_one(conn, "select name, website_url from core.workspaces where id = %s", (c.workspace_id,))
    title = desc = ""
    try:
        async with httpx.AsyncClient(timeout=10, follow_redirects=True, headers={"User-Agent": settings().user_agent}) as http:
            html = (await http.get(w["website_url"])).text[:200_000]
        m = re.search(r"<title[^>]*>(.*?)</title>", html, re.S | re.I)
        title = re.sub(r"\s+", " ", m.group(1)).strip() if m else ""
        m = re.search(r'<meta[^>]+name=["\']description["\'][^>]+content=["\']([^"\']+)', html, re.I) or \
            re.search(r'<meta[^>]+property=["\']og:description["\'][^>]+content=["\']([^"\']+)', html, re.I)
        desc = m.group(1).strip() if m else ""
    except httpx.HTTPError:
        pass
    return {"name": w["name"], "website_url": w["website_url"], "title": title, "description": desc}


@router.post("/onboarding/complete", tags=["onboarding"])
async def onboarding_complete(body: OnboardIn, bg: BackgroundTasks, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update company.profiles set one_liner = coalesce(%s, one_liner), category = coalesce(%s, category) where workspace_id = %s",
                           (body.one_liner, body.category, c.workspace_id))
        for name in {n.strip() for n in body.competitors if n.strip()}:
            await conn.execute("""insert into company.competitors (workspace_id, name, "group") values (%s,%s,'direct') on conflict do nothing""",
                               (c.workspace_id, name))
        if body.keywords:
            await research._tag(conn, c.workspace_id, "Starter keywords", "pain", body.keywords, priority="medium")
        await research.derive_us_and_switching(conn, c.workspace_id)
        await conn.execute("update core.workspaces set onboarded_at = now() where id = %s", (c.workspace_id,))
        run_id = None
        if body.build_map:
            run_id = await scalar(conn, "insert into research.map_runs (workspace_id, triggered_by) values (%s,%s) returning id",
                                  (c.workspace_id, c.user_id))
    if run_id:
        bg.add_task(research.run_map, c.workspace_id, run_id)
    return {"map_run_id": run_id}


# ─────────────────────────────────────────────────────────── today

@router.get("/today", tags=["today"])
async def today(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        signals = await fetch(conn, """select s.id, s.platform::text, s.title, s.link, s.relevance::text, s.suggested_action::text, s.why,
                   s.engagement_text, s.found_at, s.status::text, s.expires_at,
                   (select m.body from engage.messages m where m.signal_id = s.id and m.purpose = 'signal_reply' order by m.created_at desc limit 1) draft,
                   (select m.id from engage.messages m where m.signal_id = s.id and m.purpose = 'signal_reply' order by m.created_at desc limit 1) draft_id
                   from signals.signals s where s.status in ('new','drafted') and s.kind <> 'account_event'
                   order by (s.relevance = 'high') desc, s.found_at desc limit 12""")
        posts_review = await fetch(conn, """select p.id, p.title, p.platform::text, p.status::text, g.gate, g.is_clear, p.publish_at
                   from content.posts p join content.post_gate g on g.post_id = p.id
                   where p.status in ('in_review','changes_needed') order by p.due_date nulls last, p.updated_at limit 8""")
        failed = await fetch(conn, "select id, title, platform::text, notes from content.posts where status = 'failed' limit 5")
        accounts = await fetch(conn, """select a.id, a.name, a.domain, a.stage::text, a.next_step, a.priority,
                   (select s.title from signals.signals s where s.account_id = a.id order by s.found_at desc limit 1) latest_signal
                   from crm.accounts a where a.stage in ('to_reach','replied')
                   and (a.next_step_due <= current_date or exists (select 1 from signals.signals s where s.account_id = a.id and s.found_at > now() - interval '7 days'))
                   order by a.priority nulls last limit 8""")
        outreach = await fetch(conn, """select m.id, m.channel::text, m.subject, m.body, m.recommended_reason, a.name account_name, a.id account_id
                   from engage.messages m join crm.accounts a on a.id = m.account_id
                   where m.purpose = 'outreach' and m.status in ('draft','approved') order by m.created_at desc limit 6""")
        stats = await fetch_one(conn, """select
                   (select count(*)::int from signals.signals where found_at::date = current_date and kind <> 'account_event') new_signals,
                   (select count(*)::int from signals.signals where engaged_on > current_date - 7) engaged_7d,
                   (select coalesce(sum(impressions),0)::int from analytics.platform_daily where date = current_date) impressions,
                   (select coalesce(sum(d_impressions),0)::int from analytics.platform_daily where date = current_date) d_impressions,
                   (select count(*)::int from content.posts where status = 'scheduled') scheduled,
                   (select count(*)::int from content.posts where status = 'ready') ready,
                   (select count(*)::int from content.posts where status in ('in_review','changes_needed')) in_review""")
        last_run = await fetch_one(conn, """select started_at, finished_at, kept, candidates,
                   coalesce((select json_agg(json_build_object('platform', platform, 'error', error)) from signals.run_sources rs
                     where rs.run_id = r.id and rs.status = 'failed'), '[]') failed_sources
                   from signals.runs r order by started_at desc limit 1""")
        ws = await fetch_one(conn, "select name, onboarded_at, generation_mode::text from core.workspaces where id = %s", (c.workspace_id,))
    return {"workspace": ws, "stats": stats, "last_run": last_run, "signals": signals, "posts_review": posts_review,
            "failed_posts": failed, "accounts": accounts, "outreach": outreach}


# ─────────────────────────────────────────────────────────── market map

MAP_PHASES = ("product", "competitors", "adoption", "benchmarks", "distribution", "pains", "people", "accounts", "use_cases")


@router.get("/map", tags=["map"])
async def market_map(c: Ctx = Context):
    """The market map in the GTM skills' order: profile, 01 adoption, 02 problems, 03 benchmarks and competitors,
    04 use-case map, 05 solutions (topic links), 06 people, 07 target companies, distribution, how it was built.
    Never returns e-mail addresses."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        run = await fetch_one(conn, """select r.id, r.status::text, r.started_at, r.finished_at,
                coalesce((select json_agg(json_build_object('phase', p.phase_key, 'no', p.phase_no, 'status', p.status, 'error', p.error,
                  'gaps', p.gaps_note, 'counts', p.counts, 'searches', p.searches_used, 'started_at', p.started_at, 'finished_at', p.finished_at,
                  'raw_pulls', (select count(*) from research.raw_pulls rp where rp.phase_run_id = p.id)) order by p.phase_no)
                  from research.map_phase_runs p where p.run_id = r.id), '[]') phases
                from research.map_runs r order by r.created_at desc limit 1""")
        headlines = {r["phase_key"]: r["counts"] for r in await fetch(conn, """select distinct on (phase_key) phase_key, counts
                     from research.map_phase_runs where status = 'done' order by phase_key, finished_at desc""")}
        profile = await fetch_one(conn, """select w.name company_name, w.website_url, p.product_name, p.category, p.one_liner, p.product_type::text,
                   p.regions, p.open_source_relation, p.strong_today, p.missing, p.voice, p.own_repos, p.own_benchmarks, p.axis_x_label, p.axis_y_label
                   from core.workspaces w left join company.profiles p on p.workspace_id = w.id where w.id = %s""", (c.workspace_id,))
        people = await fetch(conn, """select p.id, p.full_name, p.title, p.company_name, p.person_type::text, p.what_they_did, p.what_they_did_url,
                   p.first_step, p.contact_first, p.github_login, p.location, p.followers, p.linkedin_url, p.linkedin_mark, p.x_handle, p.bluesky, p.site,
                   coalesce(p.target_account_id, p.account_id) target_account_id, a.name target_account
                   from crm.people p left join crm.accounts a on a.id = coalesce(p.target_account_id, p.account_id)
                   where p.person_type in ('builder','contributor','engineer','alumni','voice')
                   order by p.contact_first desc, p.followers desc nulls last, p.full_name""")
        for p in people:
            if not p["linkedin_url"]:
                p["linkedin_search"] = research.linkedin_search(p["full_name"], p["company_name"])
        return {
            "run": run, "headlines": {k: {h: v[h] for h in ("headline", "subtitle") if h in (v or {})} for k, v in headlines.items()},
            "profile": profile,
            "claims": await fetch(conn, """select c.id, c.text, c.number, c.approved, c.approved_at, u.name approved_by, s.url, s.label::text, s.published_on
                   from company.claims c left join research.sources s on s.id = c.source_id left join core.users u on u.id = c.approved_by
                   order by c.approved desc, c.created_at"""),
            "standard_lines": await fetch(conn, "select topic, text from company.standard_lines order by topic"),
            "listening": {
                "topics": await fetch(conn, """select t.id, t.name, t."group"::text "group", t.active,
                       coalesce((select array_agg(p.phrase order by p.phrase) from signals.tag_phrases p where p.tag_id = t.id), '{}') phrases,
                       (select count(*)::int from signals.signal_tags st where st.tag_id = t.id) signals
                       from signals.tags t where t."group" in ('topic','us','switching') order by (t."group" <> 'topic'), t.name"""),
                "platform_topics": await fetch(conn, "select platform::text, topic from signals.platform_topics order by platform, topic"),
                "category_terms": [r["term"] for r in await fetch(conn, "select term from signals.category_terms order by term")],
            },
            "anchors": await fetch(conn, """select a.id, a.value, a.label, a.note, s.url, s.label::text source_label, s.published_on, s.retrieved_at
                   from research.market_anchors a left join research.sources s on s.id = a.source_id order by a.position"""),
            "adoption": await fetch(conn, """select m.subject, m.metric, m.value::float value, m.period_start, m.period_end, m.own, m.note, m.url,
                   m.created_at pulled_at, c.name competitor, c."group"::text competitor_group
                   from research.adoption_metrics m left join company.competitors c on c.id = m.competitor_id order by m.subject, m.metric, m.period_end"""),
            "competitors": await fetch(conn, '''select id, name, domain, "group"::text, summary, pricing_model, strengths, weaknesses, where_we_win,
                   where_we_lose, landmines from company.competitors order by "group", name'''),
            "decision_metrics": await fetch(conn, "select id, name, unit, better::text, is_winning_dimension from research.decision_metrics order by is_winning_dimension desc, name"),
            "benchmarks": await fetch(conn, """select b.id, b.metric_id, coalesce(b.vendor, c.name) vendor, b.competitor_id, b.competitor_id is null own,
                   b.value_low::float value_low, b.value_high::float value_high, coalesce(b.unit, m.unit) unit, b.conditions, b.hardware, b.label::text,
                   s.url, s.published_on from research.benchmarks b join research.decision_metrics m on m.id = b.metric_id
                   left join company.competitors c on c.id = b.competitor_id left join research.sources s on s.id = b.source_id
                   order by b.value_low nulls last"""),
            "tiles": await fetch(conn, """select t.id, t.value, t.metric, t.comparison, t.traceable, s.url, s.label::text source_label, s.published_on
                   from research.headline_tiles t left join research.sources s on s.id = t.source_id order by t.position"""),
            "to_run": await fetch(conn, "select id, name, metric, versus, why, how from research.benchmark_suggestions order by position"),
            "attributes": await fetch(conn, """select a.competitor_id, a.attribute, a.value, a.rating::text from research.competitor_attributes a order by a.attribute"""),
            "heat": await fetch(conn, """select h.competitor_id, c.name competitor, i.name industry, h.level::text, h.logo_count, h.region
                   from research.competitor_industry_heat h join company.competitors c on c.id = h.competitor_id
                   join research.industries i on i.id = h.industry_id order by c.name, i.name"""),
            "pains": await fetch(conn, """select p.id, p.key, p.name, p.fit::text, p.fit_reason, p.volume_note, f.our_answer, f.proof_to_build proof, f.where_to_engage,
                   coalesce((select json_agg(json_build_object('url', e.url, 'title', e.quote, 'date', e.posted_on, 'source', e.source) order by e.posted_on desc nulls last)
                     from research.pain_exemplars e where e.pain_id = p.id), '[]') exemplars,
                   coalesce((select json_agg(json_build_object('source', pc.source, 'year', pc.year, 'count', pc.count) order by pc.year)
                     from research.pain_counts pc where pc.pain_id = p.id), '[]') counts,
                   (select count(*)::int from signals.signal_tags st join signals.tags t on t.id = st.tag_id where t.origin_pain_id = p.id) live_signals,
                   (select json_build_object('blog_url', t.blog_url, 'blog_live', t.blog_live, 'doc_url', t.doc_url, 'doc_live', t.doc_live,
                     'code_url', t.code_url, 'code_live', t.code_live, 'preview_url', t.preview_url, 'brief_url', t.brief_url)
                     from content.topics t where t.pain_id = p.id limit 1) topic
                   from research.pains p left join research.pain_fixes f on f.pain_id = p.id
                   order by array_position(array['solved','partly','not_fit'], p.fit::text), p.name"""),
            "use_cases": await fetch(conn, """select u.id, u.key, u.name, u.job, u.result::text, u.tier::text, u.axis_x_value::float axis_x, u.axis_y_value::float axis_y,
                   u.axis_x_text, u.axis_y_text, u.budget_source, u.includes, u.needs_feature,
                   coalesce((select array_agg(i.name order by i.name) from research.use_case_industries x join research.industries i on i.id = x.industry_id where x.use_case_id = u.id), '{}') industries,
                   (select count(*)::int from crm.account_use_cases a where a.use_case_id = u.id) accounts,
                   (select json_build_object('blog_url', t.blog_url, 'blog_live', t.blog_live, 'doc_url', t.doc_url, 'doc_live', t.doc_live,
                     'code_url', t.code_url, 'code_live', t.code_live, 'preview_url', t.preview_url, 'brief_url', t.brief_url, 'title', t.title)
                     from content.topics t where t.use_case_id = u.id limit 1) topic
                   from research.use_cases u order by array_position(array['pitch_now','design_partner','after_roadmap','alongside'], u.tier::text), u.name"""),
            "people": people,
            "channels": await fetch(conn, """select id, family::text, name, url, audience_size, region, relevance::text, held_by::text, rules_text,
                   disclosure_required, best_format, cadence, cost_note, publish_method::text, pick::text from research.distribution_channels
                   order by (pick = 'none'), pick, relevance, audience_size desc nulls last"""),
            "accounts": await fetch(conn, """select a.id, a.name, a.domain, a.country, i.name industry, a.priority, a.stack_text, ss.url stack_url, a.pitch, a.workload,
                   a.slide_url, a.kit_url, a.repo_url,
                   (select json_build_object('name', l.full_name, 'title', l.title, 'conf', l.leader_conf) from crm.people l
                     where l.account_id = a.id and l.person_type = 'leader' order by l.leader_conf nulls last, l.created_at limit 1) leader,
                   coalesce((select array_agg(u.key order by u.key) from crm.account_use_cases x join research.use_cases u on u.id = x.use_case_id where x.account_id = a.id), '{}') use_case_keys,
                   coalesce((select json_agg(json_build_object('type', s.signal_type, 'text', s.title, 'url', s.link, 'month', to_char(s.posted_at, 'YYYY-MM'))
                     order by s.posted_at desc nulls last) from signals.signals s where s.account_id = a.id and s.kind = 'account_event'), '[]') signals,
                   coalesce((select json_agg(json_build_object('id', p.id, 'name', p.full_name, 'type', p.person_type, 'did', p.what_they_did,
                     'url', p.what_they_did_url, 'first_step', p.first_step, 'login', p.github_login) order by p.contact_first desc, p.full_name)
                     from crm.people p where (p.target_account_id = a.id or p.account_id = a.id) and p.person_type <> 'leader'), '[]') people,
                   coalesce((select json_agg(json_build_object('member', coalesce(m.name, 'Team member'), 'count', m.n) order by m.n desc)
                     from (select u.name, count(*)::int n from crm.network_connections nc join crm.people pp on pp.id = nc.person_id
                           left join core.users u on u.id = nc.member_user_id
                           where pp.account_id = a.id or pp.target_account_id = a.id group by u.name) m), '[]') network
                   from crm.accounts a left join research.industries i on i.id = a.industry_id left join research.sources ss on ss.id = a.stack_source_id
                   where a.origin = 'map' order by a.priority nulls last, a.name"""),
        }


class MapRunIn(BaseModel):
    phases: list[Literal["product", "competitors", "adoption", "pains", "benchmarks", "use_cases", "people", "accounts", "distribution"]] | None = None


@router.post("/map/runs", tags=["map"])
async def start_map(body: MapRunIn, bg: BackgroundTasks, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        run_id = await scalar(conn, "insert into research.map_runs (workspace_id, triggered_by) values (%s,%s) returning id", (c.workspace_id, c.user_id))
    bg.add_task(research.run_map, c.workspace_id, run_id, body.phases)
    return {"run_id": run_id}


# Claims register (G5): copy may only use approved claims; approving records who and when.

class ClaimIn(BaseModel):
    text: str | None = None
    number: str | None = None
    source_url: str | None = None
    label: Literal["V", "VENDOR", "INDEP", "COMPETITOR_RUN", "UNVERIFIED"] | None = None
    approved: bool | None = None


async def _claim_source(conn, c: Ctx, body: ClaimIn):
    if not body.source_url:
        return None
    if not body.source_url.startswith("http"):
        raise HTTPException(400, "The source must be a link (https://…)")
    return await scalar(conn, """insert into research.sources (workspace_id, url, label) values (%s,%s,%s)
                                 on conflict (workspace_id, url) do update set label = coalesce(%s, research.sources.label) returning id""",
                        (c.workspace_id, body.source_url, body.label or "UNVERIFIED", body.label))


async def _claim_row(conn, claim_id):
    return await fetch_one(conn, """select c.id, c.text, c.number, c.approved, c.approved_at, u.name approved_by, s.url, s.label::text, s.published_on
                                    from company.claims c left join research.sources s on s.id = c.source_id
                                    left join core.users u on u.id = c.approved_by where c.id = %s""", (claim_id,))


@router.post("/map/claims", tags=["map"])
async def add_claim(body: ClaimIn, c: Ctx = Context):
    c.need("draft")
    if not body.text or not body.text.strip():
        raise HTTPException(400, "Write the claim")
    async with tenant(c.workspace_id, c.user_id) as conn:
        cid = await scalar(conn, "insert into company.claims (workspace_id, text, number, source_id) values (%s,%s,%s,%s) returning id",
                           (c.workspace_id, body.text.strip(), body.number, await _claim_source(conn, c, body)))
        return await _claim_row(conn, cid)


@router.patch("/map/claims/{claim_id}", tags=["map"])
async def update_claim(claim_id: UUID, body: ClaimIn, c: Ctx = Context):
    c.need("draft")
    if body.approved is not None and c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can approve claims")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if not await scalar(conn, "select 1 from company.claims where id = %s", (claim_id,)):
            raise HTTPException(404, "Claim not found")
        if body.text is not None or body.number is not None:
            if body.text is not None and not body.text.strip():
                raise HTTPException(400, "Write the claim")
            # editing an approved claim sends it back for approval, unless this same call approves it
            await conn.execute("""update company.claims set text = coalesce(%s, text), number = coalesce(%s, number),
                                  approved = false, approved_by = null, approved_at = null where id = %s""",
                               (body.text.strip() if body.text else None, body.number, claim_id))
        if body.source_url is not None:
            await conn.execute("update company.claims set source_id = %s where id = %s", (await _claim_source(conn, c, body), claim_id))
        if body.approved is not None:
            await conn.execute("""update company.claims set approved = %s, approved_by = case when %s then %s::uuid end,
                                  approved_at = case when %s then now() end where id = %s""",
                               (body.approved, body.approved, c.user_id, body.approved, claim_id))
        return await _claim_row(conn, claim_id)


@router.delete("/map/claims/{claim_id}", tags=["map"])
async def delete_claim(claim_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("delete from company.claims where id = %s", (claim_id,))
    return {"deleted": True}


# ─────────────────────────────────────────────────────────── settings

class SettingsIn(BaseModel):
    name: str | None = None
    timezone: str | None = None
    model_mode: Literal["economy", "quality"] | None = None
    generation_mode: Literal["warmgraph", "my_claude"] | None = None
    category: str | None = None
    one_liner: str | None = None
    regions: list[str] | None = None


@router.get("/settings", tags=["settings"])
async def get_settings(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        ws = await fetch_one(conn, """select w.id, w.name, w.slug, w.website_url, w.domain, w.timezone, w.edition::text, w.model_mode::text,
                                      w.generation_mode::text, p.category, p.one_liner, p.product_type::text, p.regions
                                      from core.workspaces w left join company.profiles p on p.workspace_id = w.id where w.id = %s""", (c.workspace_id,))
        ws["schedules"] = await fetch(conn, "select job::text, cron, timezone, enabled from ops.schedules order by job")
        ws["approvals"] = await fetch(conn, "select action::text, auto_approve from company.approval_policies")
        ws["traction"] = await fetch(conn, "select platform::text, min_score, min_comments, min_views, unanswered_only from signals.traction_rules")
        ws["members"] = await fetch(conn, """select u.email, u.name, m.role::text from core.workspace_members m
                                             join core.users u on u.id = m.user_id where m.workspace_id = %s""", (c.workspace_id,))
        ws["active_model"] = await _active_model(conn, c.workspace_id)
    return ws


async def _active_model(conn, workspace_id) -> dict:
    """Which model drafts right now: the first draft route that has a usable key."""
    from ...llm.router import _key_for, _routes, claude_connected
    for r in await _routes(conn, workspace_id, "draft"):
        key, byok = await _key_for(conn, r["provider"])
        if key:
            return {"provider": r["provider"], "model": r["model"], "byok": byok,
                    "open_source": r["provider"] != "anthropic", "claude_connected": await claude_connected(conn)}
    return {"provider": None, "model": None, "byok": False, "open_source": True, "claude_connected": False}


@router.patch("/settings", tags=["settings"])
async def update_settings(body: SettingsIn, c: Ctx = Context):
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can change settings")
    async with tenant(c.workspace_id, c.user_id) as conn:
        for col in ("name", "timezone", "model_mode", "generation_mode"):
            v = getattr(body, col)
            if v is not None:
                await conn.execute(f"update core.workspaces set {col} = %s where id = %s", (v, c.workspace_id))
        for col in ("category", "one_liner", "regions"):
            v = getattr(body, col)
            if v is not None:
                await conn.execute(f"update company.profiles set {col} = %s where workspace_id = %s", (v, c.workspace_id))
        if body.timezone:
            await conn.execute("update ops.schedules set timezone = %s", (body.timezone,))
    return {"updated": True}


class ScheduleIn(BaseModel):
    job: str
    cron: str
    enabled: bool = True


@router.put("/settings/schedules", tags=["settings"])
async def set_schedule(s: ScheduleIn, c: Ctx = Context):
    from croniter import croniter
    if not croniter.is_valid(s.cron):
        raise HTTPException(400, "That schedule isn't valid")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("""insert into ops.schedules (workspace_id, job, cron, enabled, timezone)
                              values (%s,%s,%s,%s,(select timezone from core.workspaces where id = %s))
                              on conflict (workspace_id, job) do update set cron = excluded.cron, enabled = excluded.enabled""",
                           (c.workspace_id, s.job, s.cron, s.enabled, c.workspace_id))
    return {"saved": True}


class ApprovalIn(BaseModel):
    action: Literal["publish_post", "send_email", "post_reply", "schedule_post"]
    auto_approve: bool


@router.put("/settings/approvals", tags=["settings"])
async def set_approval(a: ApprovalIn, c: Ctx = Context):
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can change approvals")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("""insert into company.approval_policies (workspace_id, action, auto_approve, updated_by) values (%s,%s,%s,%s)
                              on conflict (workspace_id, action) do update set auto_approve = excluded.auto_approve, updated_by = excluded.updated_by, updated_at = now()""",
                           (c.workspace_id, a.action, a.auto_approve, c.user_id))
    return {"saved": True}


@router.get("/playbook", tags=["settings"])
async def get_playbook(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, """select id, section::text, platform::text, position, rule, good_example, bad_example, origin::text, active
                                    from company.playbook_rules order by section, platform nulls first, position""")


class RuleIn(BaseModel):
    section: str
    platform: str | None = None
    rule: str
    good_example: str | None = None
    bad_example: str | None = None
    active: bool = True


@router.post("/playbook", tags=["settings"])
async def add_rule(r: RuleIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        rid = await scalar(conn, """insert into company.playbook_rules (workspace_id, section, platform, position, rule, good_example, bad_example, origin, active)
                                    values (%s,%s,%s,(select coalesce(max(position),0)+1 from company.playbook_rules where section = %s),%s,%s,%s,'manual',%s) returning id""",
                           (c.workspace_id, r.section, r.platform, r.section, r.rule, r.good_example, r.bad_example, r.active))
        await conn.execute("insert into company.playbook_changes (workspace_id, rule_id, change_text, changed_by) values (%s,%s,%s,%s)",
                           (c.workspace_id, rid, f"Added: {r.rule[:200]}", c.user_id))
    return {"id": rid}


@router.put("/playbook/{rule_id}", tags=["settings"])
async def update_rule(rule_id: UUID, r: RuleIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update company.playbook_rules set rule=%s, good_example=%s, bad_example=%s, active=%s where id = %s",
                           (r.rule, r.good_example, r.bad_example, r.active, rule_id))
        await conn.execute("insert into company.playbook_changes (workspace_id, rule_id, change_text, changed_by) values (%s,%s,%s,%s)",
                           (c.workspace_id, rule_id, f"Edited: {r.rule[:200]}", c.user_id))
    return {"updated": True}


# ─────────────────────────────────────────────────────────── connections

PROVIDERS = {"anthropic": "api_key", "cerebras": "api_key", "groq": "api_key", "openrouter": "api_key", "youtube": "api_key",
             "devto": "api_key", "composio": "api_key", "bright_data": "api_key", "apollo": "api_key", "apify": "api_key",
             "slack": "bot_token", "github": "api_key"}


class ConnectionIn(BaseModel):
    provider: str
    secret: str
    label: str | None = None
    slack_channel_id: str | None = None


@router.get("/connections", tags=["settings"])
async def list_connections(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, """select id, provider::text, label, external_account_id, status::text, is_byok, last_ok_at, last_error, created_at
                                    from integrations.connections order by provider""")
        dests = await fetch(conn, "select purpose::text, channel_id, channel_name from integrations.slack_destinations")
    return {"connections": rows, "slack_destinations": dests, "available": sorted(PROVIDERS) + ["gmail"]}


@router.post("/connections", tags=["settings"])
async def add_connection(body: ConnectionIn, c: Ctx = Context):
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can connect apps")
    field = PROVIDERS.get(body.provider)
    if not field:
        raise HTTPException(400, "Unknown app")
    is_model = body.provider in ("anthropic", "cerebras", "groq", "openrouter")
    async with tenant(c.workspace_id, c.user_id) as conn:
        cid = await scalar(conn, """insert into integrations.connections (workspace_id, provider, label, external_account_id, secret_encrypted, is_byok, connected_by)
                                    values (%s,%s,%s,%s,%s,%s,%s) on conflict (workspace_id, provider, external_account_id)
                                    do update set secret_encrypted = excluded.secret_encrypted, status = 'active', updated_at = now() returning id""",
                           (c.workspace_id, body.provider, body.label or body.provider, body.label or "default", seal({field: body.secret.strip()}),
                            is_model, c.user_id))
        if body.provider == "slack" and body.slack_channel_id:
            for purpose in ("morning", "signals", "live_today"):
                await conn.execute("""insert into integrations.slack_destinations (workspace_id, connection_id, purpose, channel_id)
                                      values (%s,%s,%s,%s) on conflict (workspace_id, purpose) do update set channel_id = excluded.channel_id,
                                      connection_id = excluded.connection_id""", (c.workspace_id, cid, purpose, body.slack_channel_id))
    return {"id": cid}


@router.delete("/connections/{connection_id}", tags=["settings"])
async def remove_connection(connection_id: UUID, c: Ctx = Context):
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can disconnect apps")
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update integrations.connections set status = 'revoked', secret_encrypted = null where id = %s", (connection_id,))
    return {"removed": True}


class KeyIn(BaseModel):
    name: str
    scopes: list[Literal["read", "draft", "publish"]] = ["read", "draft"]


@router.get("/api-keys", tags=["settings"])
async def list_keys(c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, "select id, name, scopes, last_used_at, revoked_at, created_at from core.api_keys order by created_at desc")


@router.post("/api-keys", tags=["settings"])
async def create_key(k: KeyIn, c: Ctx = Context):
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can create keys")
    key = new_api_key()
    async with tenant(c.workspace_id, c.user_id) as conn:
        kid = await scalar(conn, "insert into core.api_keys (workspace_id, name, key_hash, scopes, created_by) values (%s,%s,%s,%s,%s) returning id",
                           (c.workspace_id, k.name, hash_token(key), list(dict.fromkeys(k.scopes)), c.user_id))
    return {"id": kid, "key": key, "note": "Copy this key now. It won't be shown again."}


@router.delete("/api-keys/{key_id}", tags=["settings"])
async def revoke_key(key_id: UUID, c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        await conn.execute("update core.api_keys set revoked_at = now() where id = %s", (key_id,))
    return {"revoked": True}


@router.get("/usage", tags=["settings"])
async def usage(c: Ctx = Context, days: int = 30):
    async with tenant(c.workspace_id, c.user_id) as conn:
        by_task = await fetch(conn, """select task, model, count(*)::int calls, sum(input_tokens)::int input_tokens, sum(output_tokens)::int output_tokens,
                                       round(sum(cost_usd)::numeric, 4) cost_usd, bool_or(is_byok) byok
                                       from ops.usage_events where created_at > now() - make_interval(days => %s) group by 1, 2 order by cost_usd desc""", (days,))
        total = await scalar(conn, "select round(coalesce(sum(cost_usd),0)::numeric, 4) from ops.usage_events where created_at > now() - make_interval(days => %s)", (days,))
    return {"days": days, "total_usd": total, "by_task": by_task}


@router.post("/digests/{kind}", tags=["today"])
async def send_digest(kind: Literal["morning", "signals", "live_today"], c: Ctx = Context):
    c.need("draft")
    return await digests.send(c.workspace_id, kind)


class NotionImportIn(BaseModel):
    token: str
    sources: list[dict] = []   # [{url, kind: tags|signals|posts|assets, mapping: {field: column}}]


@router.post("/import/notion", tags=["settings"])
async def import_notion(body: NotionImportIn, c: Ctx = Context):
    """Read-only import of a Notion content hub. The token is used once and not stored."""
    if c.role not in ("owner", "admin"):
        raise HTTPException(403, "Only owners and admins can import")
    from ...connectors.notion_import import fetch_bundle, import_bundle
    try:
        bundle = await fetch_bundle(body.token, body.sources)
    except ValueError as e:
        raise HTTPException(400, str(e))
    except httpx.HTTPStatusError as e:
        raise HTTPException(400, f"Notion refused the request ({e.response.status_code}). Share the databases with your integration.")
    return await import_bundle(c.workspace_id, bundle)
