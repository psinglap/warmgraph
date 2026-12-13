"""Market pages: Problems & use cases (with problems rising from live signals), People, Distribution.

Benchmarks read GET /v1/map. Stage and link edits on a problem go through PATCH /v1/hub/topics/{id}; drafts through
POST /v1/posts/generate; person edits through PATCH /v1/people/{id}. Everything here only drafts: nothing is posted or sent.
Never returns e-mail addresses.
"""

from __future__ import annotations

import json
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ... import patterns, research
from ...auth import Context, Ctx
from ...content.hub import ensure_defaults, platform_cards
from ...db import fetch, fetch_one, scalar, tenant
from ...llm.router import NoModelConfigured, complete
from ...signals.ai import company_context
from .hub import THREAD_SQL, _render

router = APIRouter(tags=["market"])

# Signals on an item: tags from the map's origin links, tags added to its page, or a tag with the item's name.
# Expects the outer query to expose i.topic_id, i.pain_id, i.use_case_id, i.name.
ITEM_SIGNALS = """from signals.signals s join signals.signal_tags st on st.signal_id = s.id join signals.tags g on g.id = st.tag_id
  where s.kind = 'conversation' and (
    (i.pain_id is not null and g.origin_pain_id = i.pain_id) or (i.use_case_id is not null and g.origin_use_case_id = i.use_case_id)
    or lower(g.name) = lower(i.name)
    or (i.topic_id is not null and exists (select 1 from content.topic_tags x where x.tag_id = g.id and x.topic_id = i.topic_id)))"""

ITEMS_CTE = """with i as (
  select t.id topic_id, t.kind::text kind, t.title name, t.stage::text stage,
         t.pain_id, t.use_case_id, t.position, t.core_message,
         t.blog_url, t.blog_live, t.doc_url, t.doc_live, t.code_url, t.code_live, t.preview_url, t.brief_url, t.updated_at
  from content.topics t
  union all
  select null, 'problem', p.name, null, p.id, null, 100000, null, null, false, null, false, null, false, null, null, p.updated_at
  from research.pains p where not exists (select 1 from content.topics t where t.pain_id = p.id))"""

ITEM_COLS = f"""coalesce(i.topic_id, i.pain_id, i.use_case_id) id, i.*, p.fit::text fit, p.fit_reason, f.our_answer,
  p.summary, p.volume_note, coalesce(p.signals_matched, 0) signals_matched, coalesce(p.from_signals, false) from_signals,
  p.blog_title, p.blog_angle, p.repo_name, p.repo_idea, f.proof_to_build proof,
  (select count(*)::int from research.pain_exemplars e where e.pain_id = i.pain_id) items,
  coalesce((select json_object_agg(x.source, x.n) from (select coalesce(e.source, 'web') source, count(*)::int n from research.pain_exemplars e
            where e.pain_id = i.pain_id group by 1) x), '{{}}') items_by_source,
  (select count(*)::int from crm.account_pains ap where ap.pain_id = i.pain_id) companies,
  (select count(distinct s2.person_id)::int from research.pain_signals ps join signals.signals s2 on s2.id = ps.signal_id
    where ps.pain_id = i.pain_id and s2.person_id is not null) people,
  u.tier::text tier, u.result::text result, u.job, u.needs_feature,
  coalesce((select sum(c.count) from research.pain_counts c where c.pain_id = i.pain_id and c.source = 'github'), 0)::int gh,
  coalesce((select sum(c.count) from research.pain_counts c where c.pain_id = i.pain_id and c.source = 'stack_overflow'), 0)::int so,
  exists (select 1 from research.pain_counts c where c.pain_id = i.pain_id) has_counts,
  (select count(distinct s.id)::int {ITEM_SIGNALS} and s.found_at > now() - interval '14 days') signals_14d,
  (select count(distinct s.id)::int {ITEM_SIGNALS} and s.found_at > now() - interval '7 days') last_7d,
  (select count(distinct s.id)::int {ITEM_SIGNALS} and s.found_at <= now() - interval '7 days' and s.found_at > now() - interval '14 days') prev_7d,
  (select count(*)::int from content.thread_topics x where x.topic_id = i.topic_id) threads,
  (select count(*)::int from content.posts q where q.topic_id = i.topic_id) posts,
  (select count(*)::int from content.posts q where q.topic_id = i.topic_id and q.status in ('idea','draft')) drafts"""

ITEM_FROM = """from i left join research.pains p on p.id = i.pain_id left join research.pain_fixes f on f.pain_id = i.pain_id
  left join research.use_cases u on u.id = i.use_case_id"""

ORDER = """order by array_position(array['solved','partly','not_fit'], p.fit::text) nulls last,
  (select count(*) from research.pain_exemplars e where e.pain_id = i.pain_id) desc,
  array_position(array['pitch_now','design_partner','after_roadmap','alongside'], u.tier::text) nulls last, i.position, i.name"""


async def _product(conn, ws) -> dict:
    return await fetch_one(conn, """select coalesce(p.product_name, w.name) product, p.axis_x_label, p.axis_y_label
                                    from core.workspaces w left join company.profiles p on p.workspace_id = w.id where w.id = %s""", (ws,)) or {}


def _rising(r: dict) -> bool:
    return bool(patterns.classify(0, r.get("last_7d") or 0, r.get("prev_7d") or 0))


CANDIDATE_SQL = """select c.id, c.tag_id, c.name, c.kind::text, c.signals_14d, c.last_7d, c.prev_7d, c.phrases, c.examples, c.reason,
  c.status, c.topic_id, c.detected_at, c.updated_at, g."group"::text tag_group
  from research.problem_candidates c join signals.tags g on g.id = c.tag_id"""


# ─────────────────────────────────────────────────────────── problems & use cases

@router.get("/market/problems")
async def list_problems(c: Ctx = Context):
    """Every problem and use case (tracked pages first, then map items without a page), plus open candidates."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        items = await fetch(conn, f"{ITEMS_CTE} select {ITEM_COLS} {ITEM_FROM} {ORDER}")
        cands = await fetch(conn, CANDIDATE_SQL + " where c.status = 'open' order by c.last_7d desc, c.signals_14d desc, c.name")
        last = await scalar(conn, "select max(updated_at) from research.problem_candidates")
        meta = await _product(conn, c.workspace_id)
    for r in items:
        r["rising"] = _rising(r)
    return {"items": items, "candidates": cands, "checked_at": last, **meta}


@router.post("/market/problems/detect")
async def detect_now(c: Ctx = Context):
    """Look for problems rising from live signals now (the worker also does this daily)."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await patterns.detect(conn, c.workspace_id)


class AddIn(BaseModel):
    kind: Literal["problem", "use_case"] | None = None
    title: str | None = None


@router.post("/market/candidates/{candidate_id}/add")
async def add_candidate(candidate_id: UUID, body: AddIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        res = await patterns.add_as_topic(conn, c.workspace_id, candidate_id, c.user_id, body.kind, (body.title or "").strip() or None)
    if not res:
        raise HTTPException(404, "Candidate not found")
    return res


@router.post("/market/candidates/{candidate_id}/dismiss")
async def dismiss_candidate(candidate_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if not await patterns.dismiss(conn, candidate_id, c.user_id):
            raise HTTPException(404, "Candidate not found")
    return {"dismissed": True}


async def _item(conn, item_id: UUID) -> dict | None:
    return await fetch_one(conn, f"{ITEMS_CTE} select {ITEM_COLS} {ITEM_FROM} where coalesce(i.topic_id, i.pain_id, i.use_case_id) = %s", (item_id,))


@router.get("/market/problems/{item_id}")
async def get_problem(item_id: UUID, c: Ctx = Context):
    """One problem or use case by page id, map problem id or map use-case id: what engineers face, how often, the answer,
    the use-case detail, live signals, problem threads, posts on it and the enabled channels to draft for."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        it = await _item(conn, item_id)
        if not it:
            # a page created for a map item is reachable by the map id too
            tid = await scalar(conn, "select id from content.topics where pain_id = %s or use_case_id = %s limit 1", (item_id, item_id))
            it = await _item(conn, tid) if tid else None
        if not it:
            raise HTTPException(404, "Problem or use case not found")
        it["rising"] = _rising(it)
        if it["pain_id"]:
            it["pain"] = await fetch_one(conn, """select p.fit::text fit, p.fit_reason, p.volume_note, f.our_answer, f.proof_to_build proof, f.where_to_engage,
                coalesce((select json_agg(json_build_object('url', e.url, 'title', e.quote, 'date', e.posted_on, 'source', e.source, 'author', e.author)
                  order by e.posted_on desc nulls last) from research.pain_exemplars e where e.pain_id = p.id), '[]') exemplars,
                coalesce((select json_agg(json_build_object('source', pc.source, 'year', pc.year, 'count', pc.count) order by pc.year)
                  from research.pain_counts pc where pc.pain_id = p.id), '[]') counts
                from research.pains p left join research.pain_fixes f on f.pain_id = p.id where p.id = %s""", (it["pain_id"],))
        it["company_list"] = await fetch(conn, """select a.id, a.name, a.priority, a.why_now from crm.account_pains ap join crm.accounts a on a.id = ap.account_id
                                                  where ap.pain_id = %s order by a.priority nulls last, a.name limit 20""", (it["pain_id"],)) if it["pain_id"] else []
        it["people_list"] = await fetch(conn, """select distinct on (pe.id) pe.id, pe.full_name, pe.title, pe.company_name, pe.role_kind
                                                 from research.pain_signals ps join signals.signals s on s.id = ps.signal_id
                                                 join crm.people pe on pe.id = s.person_id where ps.pain_id = %s limit 20""", (it["pain_id"],)) if it["pain_id"] else []
        if it["use_case_id"]:
            it["use_case"] = await fetch_one(conn, """select u.key, u.job, u.result::text, u.tier::text, u.axis_x_text, u.axis_y_text, u.budget_source,
                u.includes, u.needs_feature,
                coalesce((select array_agg(i.name order by i.name) from research.use_case_industries x join research.industries i on i.id = x.industry_id
                  where x.use_case_id = u.id), '{}') industries,
                coalesce((select json_agg(json_build_object('id', a.id, 'name', a.name) order by a.priority nulls last, a.name)
                  from crm.account_use_cases x join crm.accounts a on a.id = x.account_id where x.use_case_id = u.id), '[]') accounts
                from research.use_cases u where u.id = %s""", (it["use_case_id"],))
        it["signals"] = await fetch(conn, f"""with i as (select %s::uuid topic_id, %s::uuid pain_id, %s::uuid use_case_id, %s::text name)
            select s.id, s.title, s.link url, s.platform::text platform, s.found_at, s.posted_at, s.status::text, s.author_handle,
                   min(st.matched_phrase) matched_phrase
            {ITEM_SIGNALS.replace('from signals.signals s', 'from i, signals.signals s', 1)} and s.found_at > now() - interval '30 days'
            group by s.id order by s.found_at desc limit 25""", (it["topic_id"], it["pain_id"], it["use_case_id"], it["name"]))
        it["threads"] = []
        it["post_list"] = []
        if it["topic_id"]:
            it["threads"] = await fetch(conn, THREAD_SQL + """ where exists (select 1 from content.thread_topics x where x.thread_id = h.id and x.topic_id = %s)
                                                              order by h.last_activity_on desc nulls last limit 50""", (it["topic_id"],))
            it["post_list"] = await fetch(conn, """select id, title, platform::text, asset_type::text, status::text, links_to, live_url, updated_at,
                case when platform = 'web' and asset_type = 'doc' then 'docs' when platform = 'web' then 'blog'
                     when platform = 'hashnode' then 'devto' else platform::text end card
                from content.posts where topic_id = %s order by updated_at desc""", (it["topic_id"],))
            it["candidate"] = await fetch_one(conn, CANDIDATE_SQL + " where c.topic_id = %s limit 1", (it["topic_id"],))
        meta = await _product(conn, c.workspace_id)
    for h in it["threads"]:
        _render(h)
    async with tenant(c.workspace_id, c.user_id) as conn:
        await ensure_defaults(conn, c.workspace_id)
    async with tenant(c.workspace_id, c.user_id) as conn:
        it["channels"] = [{k: x[k] for k in ("card", "label", "platform", "enabled")} for x in await platform_cards(conn)]
    return {**it, **meta}


@router.post("/market/problems/{item_id}/track")
async def track(item_id: UUID, c: Ctx = Context):
    """Give a map problem or use case its own page (topic) so it can get proof, drafts and threads."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        tid = await scalar(conn, "select id from content.topics where id = %s or pain_id = %s or use_case_id = %s limit 1", (item_id, item_id, item_id))
        if tid:
            return {"topic_id": tid, "created": False}
        p = await fetch_one(conn, """select p.name, f.our_answer from research.pains p left join research.pain_fixes f on f.pain_id = p.id
                                     where p.id = %s""", (item_id,))
        u = None if p else await fetch_one(conn, "select name, job from research.use_cases where id = %s", (item_id,))
        if not p and not u:
            raise HTTPException(404, "Problem or use case not found")
        tid = await scalar(conn, """insert into content.topics (workspace_id, kind, pain_id, use_case_id, title, core_message, owner_user_id, position)
                                    values (%s,%s,%s,%s,%s,%s,%s,(select coalesce(max(position),0)+1 from content.topics)) returning id""",
                           (c.workspace_id, "problem" if p else "use_case", item_id if p else None, None if p else item_id,
                            (p or u)["name"], p["our_answer"] if p else u["job"], c.user_id))
    return {"topic_id": tid, "created": True}


# ─────────────────────────────────────────────────────────── people

PEOPLE_TYPES = ("builder", "contributor", "engineer", "alumni", "voice", "leader")
PEOPLE_SQL = """select p.id, p.full_name, p.title, p.company_name, p.person_type::text, p.what_they_did, p.what_they_did_url, p.first_step,
  p.contact_first, p.github_login, p.location, p.followers, p.linkedin_url, p.linkedin_mark, p.x_handle, p.bluesky, p.site,
  p.role_kind, p.why_them, p.opener, p.bio, p.team, p.seniority, p.profiles, p.lead_source, p.enriched_at,
  (select count(*)::int from signals.signals s where s.person_id = p.id) signals,
  (select json_build_object('title', s.title, 'url', s.link, 'platform', s.platform, 'at', coalesce(s.posted_at, s.found_at))
     from signals.signals s where s.person_id = p.id order by coalesce(s.posted_at, s.found_at) desc limit 1) latest_signal,
  coalesce(p.target_account_id, p.account_id) target_account_id, a.name target_account, p.contacted_at, cu.name contacted_by,
  p.email is not null has_email,
  exists (select 1 from crm.network_connections n where n.person_id = p.id) warm,
  (select json_build_object('id', m.id, 'channel', m.channel, 'subject', m.subject, 'body', m.body, 'reason', m.recommended_reason,
                            'status', m.status, 'created_at', m.created_at)
     from engage.messages m where m.person_id = p.id and m.status in ('draft','approved') order by m.created_at desc limit 1) draft
  from crm.people p left join crm.accounts a on a.id = coalesce(p.target_account_id, p.account_id)
  left join core.users cu on cu.id = p.contacted_by"""


def _person_out(p: dict) -> dict:
    if not p["linkedin_url"]:
        p["linkedin_search"] = research.linkedin_search(p["full_name"], p["company_name"])
    return p


@router.get("/market/people")
async def list_people(c: Ctx = Context):
    """People found around the product (builders, contributors, engineers at targets, alumni, voices, leaders)."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, PEOPLE_SQL + """ where p.person_type = any(%s::crm.person_type[])
                                                 order by p.contact_first desc, (p.contacted_at is not null),
                                                 array_position(array['champion','buyer','advocate','user'], p.role_kind) nulls last,
                                                 p.followers desc nulls last, p.full_name""",
                           (list(PEOPLE_TYPES),))
        meta = await _product(conn, c.workspace_id)
    return {"people": [_person_out(p) for p in rows], **meta}


class ContactedIn(BaseModel):
    contacted: bool = True
    channel: str | None = None
    note: str | None = None


@router.post("/market/people/{person_id}/contacted")
async def mark_contacted(person_id: UUID, body: ContactedIn, c: Ctx = Context):
    """Record that someone on the team reached this person (or undo it). Adds a note to the timeline; sends nothing."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        p = await fetch_one(conn, """update crm.people set contacted_at = case when %s then now() end, contacted_by = case when %s then %s::uuid end
                                     where id = %s returning id, coalesce(target_account_id, account_id) account_id, full_name""",
                            (body.contacted, body.contacted, c.user_id, person_id))
        if not p:
            raise HTTPException(404, "Person not found")
        if body.contacted:
            summary = f"Contacted {p['full_name']}" + (f" via {body.channel.replace('_', ' ')}" if body.channel else "") + (f": {body.note}" if body.note else "")
            await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, actor_user_id, summary)
                                  values (%s,%s,%s,'note',now(),%s,%s)""", (c.workspace_id, p["account_id"], person_id, c.user_id, summary[:500]))
        return _person_out(await fetch_one(conn, PEOPLE_SQL + " where p.id = %s", (person_id,)))


PERSON_COMPOSE_SCHEMA = {"type": "object", "properties": {
    "channel": {"type": "string", "enum": ["email", "linkedin_note", "x_reply", "github_comment"]},
    "reason": {"type": "string"}, "subject": {"type": "string"}, "body": {"type": "string"}},
    "required": ["channel", "reason", "subject", "body"], "additionalProperties": False}

PERSON_RULES = """You write a first message to one person who builds with, contributes to, works at a target of, or talks
about the space of the product below. It is a DRAFT a person on the team edits and sends themselves.
Pick the channel from the facts: a LinkedIn note when there is a LinkedIn profile or a warm connection, a GitHub comment
only to continue a public thread they started, X when they are active there, email only when an email exists.
Open with the specific thing they built, wrote or said (from the facts), then one honest line on why you are reaching out,
then one small ask (the first step if one is given). 300 characters for a LinkedIn note; under 120 words otherwise.
No hype, no claims about the industry, nothing that isn't in the facts. "subject": email only, else empty."""


class PersonComposeIn(BaseModel):
    channel: Literal["email", "linkedin_note", "x_reply", "github_comment"] | None = None


@router.post("/market/people/{person_id}/compose")
async def compose_person(person_id: UUID, body: PersonComposeIn, c: Ctx = Context):
    """Draft a first message to one person (saved as a draft message; never sent)."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        p = await fetch_one(conn, """select p.id, p.full_name, p.title, p.company_name, p.person_type::text relationship, p.what_they_did,
            p.what_they_did_url, p.first_step, p.github_login, p.x_handle, p.linkedin_url is not null has_linkedin, p.email is not null has_email,
            exists (select 1 from crm.network_connections n where n.person_id = p.id) warm,
            coalesce(p.target_account_id, p.account_id) account_id, a.name target_account
            from crm.people p left join crm.accounts a on a.id = coalesce(p.target_account_id, p.account_id) where p.id = %s""", (person_id,))
        if not p:
            raise HTTPException(404, "Person not found")
        sigs = await fetch(conn, """select title, link, posted_at::date::text d from signals.signals where person_id = %s
                                    order by found_at desc limit 5""", (person_id,))
        facts = json.dumps({"person": {k: v for k, v in p.items() if k not in ("id", "account_id")}, "their_recent_posts": sigs}, default=str, ensure_ascii=False)
        hint = f"\nUse this channel: {body.channel}" if body.channel else ""
        try:
            res = await complete(conn, c.workspace_id, "draft", PERSON_RULES + "\n\n" + await company_context(conn),
                                 "Facts:\n" + facts + hint, schema=PERSON_COMPOSE_SCHEMA, max_tokens=1000)
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or use your Claude through MCP.")
        d = res.data
        channel = body.channel or d["channel"]
        if channel == "email" and not p["has_email"]:
            channel = "linkedin_note"
        mid = await scalar(conn, """insert into engage.messages (workspace_id, purpose, channel, account_id, person_id, subject, body,
                                    recommended_reason, model, created_by, created_via) values (%s,'outreach',%s,%s,%s,%s,%s,%s,%s,%s,'warmgraph_ai') returning id""",
                           (c.workspace_id, channel, p["account_id"], person_id, (d.get("subject") or None) if channel == "email" else None,
                            d["body"], d["reason"], res.model, c.user_id))
    return {"id": mid, "channel": channel, "subject": d.get("subject") if channel == "email" else None, "body": d["body"], "reason": d["reason"],
            "status": "draft"}


# ─────────────────────────────────────────────────────────── distribution

LISTING_FAMILIES = ("directory", "marketplace")
CHANNEL_SQL = """select c.id, c.family::text, c.listing_kind, c.name, c.url, c.audience_size, c.audience_text, c.region, c.relevance::text,
  c.held_by::text, cm.name held_by_competitor, c.rules_text, c.disclosure_required, c.best_format, c.cadence, c.cost_note, c.publish_method::text,
  c.pick::text, c.competitors_listed, c.listing_evidence, c.listing_url, c.action, c.status, c.listed_url, c.status_changed_at, c.updated_at
  from research.distribution_channels c left join company.competitors cm on cm.id = c.competitor_id"""


@router.get("/market/distribution")
async def distribution(c: Ctx = Context):
    """Where to list and post: listing platforms (where similar products are listed) first, then channels."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        rows = await fetch(conn, CHANNEL_SQL + """ order by (c.family::text not in ('directory','marketplace')), (c.status = 'skipped'),
            cardinality(c.competitors_listed) desc, c.relevance nulls last, c.audience_size desc nulls last, c.name""")
        run = await fetch_one(conn, """select p.status, p.error, p.gaps_note gaps, p.started_at, p.finished_at, p.counts
                                       from research.map_phase_runs p where p.phase_key = 'distribution' order by p.started_at desc nulls last limit 1""")
        meta = await _product(conn, c.workspace_id)
        competitors = [r["name"] for r in await fetch(conn, 'select name from company.competitors order by "group", name')]
    return {"channels": rows, "run": run, "competitors": competitors, **meta}


class ChannelPatch(BaseModel):
    status: Literal["suggested", "in_progress", "listed", "skipped"] | None = None
    listed_url: str | None = None
    action: str | None = None


@router.patch("/market/distribution/{channel_id}")
async def update_channel(channel_id: UUID, body: ChannelPatch, c: Ctx = Context):
    c.need("draft")
    fields = body.model_dump(exclude_unset=True)
    if "listed_url" in fields:
        u = (fields["listed_url"] or "").strip() or None
        if u and not u.startswith(("https://", "http://")):
            raise HTTPException(422, "Links must start with https://")
        fields["listed_url"] = u
    if "action" in fields:
        fields["action"] = (fields["action"] or "").strip()[:80] or None
    if not fields:
        raise HTTPException(400, "Nothing to change")
    sets = ", ".join(f"{k} = %s" for k in fields) + (", status_changed_at = now()" if "status" in fields else "")
    async with tenant(c.workspace_id, c.user_id) as conn:
        row = await fetch_one(conn, f"update research.distribution_channels set {sets} where id = %s returning id", (*fields.values(), channel_id))
        if not row:
            raise HTTPException(404, "Channel not found")
        return await fetch_one(conn, CHANNEL_SQL + " where c.id = %s", (channel_id,))
