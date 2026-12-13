"""Accounts, people, the timeline, AI brief, the reach-out composer, and messages."""

from __future__ import annotations

import json
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ... import network
from ...auth import Context, Ctx
from ...connectors import gmail
from ...db import fetch, fetch_one, scalar, tenant
from ...llm.router import NoModelConfigured, complete
from ...signals.ai import company_context

router = APIRouter(tags=["accounts"])

STAGES = ("to_reach", "reached", "replied", "meeting", "not_now")

# People at account `a` someone on the team is connected to (match confirmed or added by hand; never a rejected match).
WARM_PEOPLE_SQL = """select p.id from crm.people p where p.account_id = a.id
    and exists (select 1 from crm.network_connections n where n.person_id = p.id)
    and not exists (select 1 from crm.network_matches x where x.person_id = p.id and x.account_id = a.id and x.status = 'rejected')"""
PERSON_COLS = """p.id, p.full_name, p.title, p.email, p.email_status::text, p.linkedin_url, p.github_login, p.x_handle,
    p.person_type::text, p.leader_conf::text, p.company_name, p.account_id, p.target_account_id, ta.name target_account_name,
    p.what_they_did, p.what_they_did_url, p.first_step, p.contact_first, p.linkedin_mark, p.bluesky, p.site, p.lead_source,
    p.location, p.seniority, p.is_technical, p.role_kind, p.why_them, p.opener, p.bio, p.team, p.profiles, p.enriched_at"""


# Source filter on the Companies page -> crm.accounts.origin values.
SOURCES: dict[str, list[str]] = {"map": ["map"], "signal": ["signal"], "event": ["event"], "manual": ["manual", "gmail", "network"]}

LATEST_SIGNAL_SQL = """(select json_build_object('id', s.id, 'platform', s.platform, 'signal_type', s.signal_type, 'title', s.title,
       'link', s.link, 'at', coalesce(s.posted_at, s.found_at), 'author', coalesce(s.author_name, s.author_handle),
       'tag', (select t.name from signals.signal_tags x join signals.tags t on t.id = x.tag_id where x.signal_id = s.id
               order by t.name limit 1))
     from signals.signals s where s.account_id = a.id order by coalesce(s.posted_at, s.found_at) desc limit 1)"""
PEOPLE_TOP_SQL = """(select coalesce(json_agg(x), '[]') from (
       select p.id, p.full_name, p.title, p.github_login, p.linkedin_url, p.x_handle, p.site, p.what_they_did, p.what_they_did_url,
              p.lead_source
       from crm.people p where p.account_id = a.id or p.target_account_id = a.id
       order by (p.what_they_did is not null) desc, p.contact_first desc, p.seniority nulls last, p.updated_at desc limit 3) x)"""


@router.get("/accounts")
async def list_accounts(c: Ctx = Context, stage: str | None = None, q: str | None = None, limit: int = 200,
                        network: Literal["all", "has", "none"] = "all",
                        source: Literal["all", "map", "signal", "event", "manual"] = "all"):
    where, params = ["true"], []
    if source != "all":
        where.append("a.origin::text = any(%s)"); params.append(SOURCES[source])
    if network != "all":
        where.append(("" if network == "has" else "not ") + f"exists ({WARM_PEOPLE_SQL})")
    if stage:
        where.append("a.stage = any(%s::crm.account_stage[])"); params.append(stage.split(","))
    if q:
        where.append("(a.name ilike %s or a.domain ilike %s)"); params += [f"%{q}%", f"%{q}%"]
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch(conn, f"""
            select a.id, a.name, a.domain, a.country, i.name industry, a.priority, a.stage::text, a.pitch, a.next_step,
                   a.next_step_due, a.last_touch_at, a.origin::text, a.why_now, a.fit_score, a.hq, a.employee_range, a.funding_stage,
                   a.tech_stack, a.moving_off, a.enriched_at,
                   coalesce((select json_agg(json_build_object('id', pa.id, 'name', pa.name) order by pa.name) from crm.account_pains ap
                             join research.pains pa on pa.id = ap.pain_id where ap.account_id = a.id), '[]') problems,
                   (select count(*)::int from signals.signals s where s.account_id = a.id and s.found_at > now() - interval '30 days') signals_30d,
                   (select count(*)::int from crm.people p where p.account_id = a.id or p.target_account_id = a.id) people,
                   {LATEST_SIGNAL_SQL} latest_signal, {PEOPLE_TOP_SQL} people_top,
                   (select count(*)::int from ({WARM_PEOPLE_SQL}) w) network,
                   (select coalesce(json_agg(json_build_object('user_id', m.member_user_id, 'name', u.name, 'n', m.n) order by m.n desc), '[]')
                      from (select n.member_user_id, count(distinct n.person_id)::int n from crm.network_connections n
                            where n.person_id in ({WARM_PEOPLE_SQL}) group by 1) m join core.users u on u.id = m.member_user_id) network_by
            from crm.accounts a left join research.industries i on i.id = a.industry_id
            where {' and '.join(where)}
            order by a.priority nulls last, a.fit_score desc nulls last, signals_30d desc,
                     (select max(coalesce(s.posted_at, s.found_at)) from signals.signals s where s.account_id = a.id) desc nulls last,
                     a.last_touch_at desc nulls last, a.name limit %s""", params + [min(limit, 500)])


@router.get("/accounts/sources")
async def account_sources(c: Ctx = Context):
    """How many companies came from each source (the filter chips on Companies), plus events and guests to review."""
    async with tenant(c.workspace_id, c.user_id) as conn:
        by = {r["origin"]: r["n"] for r in await fetch(conn, "select origin::text, count(*)::int n from crm.accounts group by 1")}
    out = {k: sum(by.get(o, 0) for o in v) for k, v in SOURCES.items()}
    return {"all": sum(by.values()), **out}


@router.post("/accounts/link-signal-authors")
async def link_authors(c: Ctx = Context, limit: int = 50):
    """Backfill: look up the authors of kept signals (free GitHub / dev.to / Stack Overflow profiles), add them as people
    and their company as an account found from live signals."""
    from ...signal_accounts import link_signal_authors
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await link_signal_authors(conn, c.workspace_id, limit=min(max(limit, 1), 200))


class AccountIn(BaseModel):
    name: str
    domain: str | None = None
    country: str | None = None
    priority: int | None = None
    pitch: str | None = None


@router.post("/accounts")
async def create_account(a: AccountIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch_one(conn, """insert into crm.accounts (workspace_id, name, domain, country, priority, pitch, owner_user_id)
                                        values (%s,%s,lower(%s),%s,%s,%s,%s) returning id""",
                               (c.workspace_id, a.name, a.domain, a.country, a.priority, a.pitch, c.user_id))


@router.get("/accounts/{account_id}")
async def get_account(account_id: UUID, c: Ctx = Context):
    async with tenant(c.workspace_id, c.user_id) as conn:
        a = await fetch_one(conn, """select a.*, a.stage::text stage, a.origin::text origin, i.name industry
                                     from crm.accounts a left join research.industries i on i.id = a.industry_id where a.id = %s""", (account_id,))
        if not a:
            raise HTTPException(404, "Account not found")
        a["people"] = await fetch(conn, f"""select {PERSON_COLS},
                   exists (select 1 from crm.network_connections n where n.person_id = p.id) warm,
                   (select coalesce(json_agg(json_build_object('id', s.id, 'platform', s.platform, 'title', s.title, 'link', s.link,
                           'at', coalesce(s.posted_at, s.found_at)) order by coalesce(s.posted_at, s.found_at) desc), '[]')
                      from signals.signals s where s.person_id = p.id) signals
                   from crm.people p left join crm.accounts ta on ta.id = p.target_account_id
                   where p.account_id = %s or p.target_account_id = %s
                   order by p.contact_first desc, p.seniority nulls last, p.full_name""", (account_id, account_id))
        a["warm_paths"] = await network.warm_paths(conn, account_id)
        a["timeline"] = await fetch(conn, """select id, type::text, occurred_at, summary, url, ref_table, ref_id
                   from crm.activities where account_id = %s order by occurred_at desc limit 100""", (account_id,))
        a["signals"] = await fetch(conn, """select s.id, s.platform::text, s.signal_type::text, s.kind::text, s.title, s.excerpt, s.link,
                   s.relevance::text, s.status::text, s.found_at, s.posted_at, s.why, s.engagement_text,
                   coalesce(s.author_name, s.author_handle) author, s.person_id, p.full_name person_name,
                   p.github_login person_github, p.linkedin_url person_linkedin, p.x_handle person_x,
                   coalesce((select json_agg(json_build_object('tag', t.name, 'phrase', x.matched_phrase) order by t.name)
                             from signals.signal_tags x join signals.tags t on t.id = x.tag_id where x.signal_id = s.id), '[]') tags
                   from signals.signals s left join crm.people p on p.id = s.person_id
                   where s.account_id = %s order by coalesce(s.posted_at, s.found_at) desc limit 50""", (account_id,))
        a["messages"] = await fetch(conn, """select id, purpose::text, channel::text, subject, body, status::text, recommended_reason,
                   person_id, sent_at, created_at from engage.messages where account_id = %s order by created_at desc limit 50""", (account_id,))
        a["use_cases"] = await fetch(conn, """select u.key, u.name from crm.account_use_cases x join research.use_cases u on u.id = x.use_case_id
                   where x.account_id = %s""", (account_id,))
        a["problems"] = await fetch(conn, """select pa.id, pa.key, pa.name, pa.fit::text fit from crm.account_pains x join research.pains pa on pa.id = x.pain_id
                   where x.account_id = %s order by pa.name""", (account_id,))
    return a


class AccountPatch(BaseModel):
    stage: Literal["to_reach", "reached", "replied", "meeting", "not_now"] | None = None
    priority: int | None = None
    next_step: str | None = None
    next_step_due: str | None = None
    pitch: str | None = None
    note: str | None = None
    slide_url: str | None = None     # "" clears a link
    kit_url: str | None = None
    repo_url: str | None = None
    leader_note: str | None = None


LINK_FIELDS = ("slide_url", "kit_url", "repo_url", "leader_note")
PersonType = Literal["leader", "engineer", "contributor", "builder", "alumni", "voice", "attendee"]


@router.patch("/accounts/{account_id}")
async def update_account(account_id: UUID, p: AccountPatch, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        old = await fetch_one(conn, "select stage::text from crm.accounts where id = %s", (account_id,))
        if not old:
            raise HTTPException(404, "Account not found")
        fields = {k: v for k, v in p.model_dump(exclude={"note"}).items() if v is not None}
        for k in LINK_FIELDS:
            if k in fields:
                fields[k] = fields[k].strip() or None
                if k != "leader_note" and fields[k] and not fields[k].startswith(("https://", "http://")):
                    raise HTTPException(422, "Links must start with https://")
        if fields:
            sets = ", ".join(f"{k} = %s" for k in fields)
            await conn.execute(f"update crm.accounts set {sets} where id = %s", (*fields.values(), account_id))
        if p.stage and p.stage != old["stage"]:
            await conn.execute("""insert into crm.activities (workspace_id, account_id, type, occurred_at, actor_user_id, summary)
                                  values (%s,%s,'stage_change',now(),%s,%s)""",
                               (c.workspace_id, account_id, c.user_id, f"Stage: {old['stage']} → {p.stage}"))
        if p.note:
            await conn.execute("""insert into crm.activities (workspace_id, account_id, type, occurred_at, actor_user_id, summary)
                                  values (%s,%s,'note',now(),%s,%s)""", (c.workspace_id, account_id, c.user_id, p.note))
    return {"updated": True}


class PersonIn(BaseModel):
    full_name: str
    title: str | None = None
    email: str | None = None
    linkedin_url: str | None = None
    x_handle: str | None = None
    github_login: str | None = None
    person_type: PersonType | None = None
    what_they_did: str | None = None
    first_step: str | None = None
    contact_first: bool = False


@router.post("/accounts/{account_id}/people")
async def add_person(account_id: UUID, p: PersonIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        return await fetch_one(conn, """insert into crm.people (workspace_id, account_id, full_name, title, email, linkedin_url, x_handle, github_login,
                                        person_type, what_they_did, first_step, contact_first)
                                        values (%s,%s,%s,%s,lower(%s),%s,%s,%s,%s,%s,%s,%s) returning id""",
                               (c.workspace_id, account_id, p.full_name, p.title, p.email, p.linkedin_url, p.x_handle, p.github_login,
                                p.person_type, p.what_they_did, p.first_step, p.contact_first))


class PersonPatch(BaseModel):
    """CRM fields for outreach (relationships skill). Send "" to clear a text field."""
    full_name: str | None = None
    title: str | None = None
    email: str | None = None
    company_name: str | None = None
    person_type: PersonType | Literal[""] | None = None
    what_they_did: str | None = None
    what_they_did_url: str | None = None
    first_step: str | None = None
    contact_first: bool | None = None
    linkedin_url: str | None = None
    linkedin_mark: Literal["self", "probable", "search", ""] | None = None
    github_login: str | None = None
    x_handle: str | None = None
    bluesky: str | None = None
    site: str | None = None
    lead_source: str | None = None
    target_account_id: UUID | Literal[""] | None = None


@router.patch("/people/{person_id}")
async def update_person(person_id: UUID, p: PersonPatch, c: Ctx = Context):
    c.need("draft")
    fields: dict = {}
    for k, v in p.model_dump(exclude_none=True).items():
        if isinstance(v, str):
            v = v.strip() or None
        if k == "full_name" and not v:
            raise HTTPException(400, "A person needs a name")
        if k in ("what_they_did_url", "site", "linkedin_url", "bluesky") and v and not v.startswith(("https://", "http://")):
            raise HTTPException(422, "Links must start with https://")
        fields[k] = v.lower() if k == "email" and v else v
    if not fields:
        return {"updated": False}
    async with tenant(c.workspace_id, c.user_id) as conn:
        if fields.get("email") and await fetch_one(conn, "select 1 from crm.people where email = %s and id <> %s", (fields["email"], person_id)):
            raise HTTPException(409, "Another person already has that email")
        if fields.get("linkedin_url") and await fetch_one(conn, "select 1 from crm.people where linkedin_url = %s and id <> %s",
                                                          (fields["linkedin_url"], person_id)):
            raise HTTPException(409, "Another person already has that LinkedIn profile")
        casts = {"person_type": "::crm.person_type"}
        sets = ", ".join(f"{k} = %s{casts.get(k, '')}" for k in fields)
        row = await fetch_one(conn, f"update crm.people set {sets} where id = %s returning id", (*fields.values(), person_id))
        if not row:
            raise HTTPException(404, "Person not found")
    return {"updated": True}


async def _account_facts(conn, account_id: UUID) -> tuple[dict, str]:
    a = await fetch_one(conn, "select name, domain, stage::text, pitch, stack_text, ai_summary from crm.accounts where id = %s", (account_id,))
    if not a:
        raise HTTPException(404, "Account not found")
    sig = await fetch(conn, """select id, platform::text, title, link, posted_at::date::text d, excerpt from signals.signals
                               where account_id = %s order by found_at desc limit 10""", (account_id,))
    acts = await fetch(conn, """select type::text, occurred_at::date::text d, summary from crm.activities
                                where account_id = %s order by occurred_at desc limit 15""", (account_id,))
    people = await fetch(conn, """select id, full_name, title, email, email_status::text, linkedin_url, x_handle,
                                  person_type::text relationship, what_they_did, first_step, contact_first,
                                  exists (select 1 from crm.network_connections n where n.person_id = p.id) warm
                                  from crm.people p where account_id = %s""", (account_id,))
    facts = {"account": a, "signals": sig, "timeline": acts, "people": people}
    return facts, json.dumps(facts, default=str, ensure_ascii=False)


BRIEF_SCHEMA = {"type": "object", "properties": {
    "summary": {"type": "string"}, "next_step": {"type": "string"}},
    "required": ["summary", "next_step"], "additionalProperties": False}


@router.post("/accounts/{account_id}/brief")
async def brief(account_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        _, facts = await _account_facts(conn, account_id)
        system = ("You keep a short account brief for a sales team. Summarize where things stand in 2-3 plain sentences, "
                  "using only the facts given, then give one concrete next step. No hype.\n\n" + await company_context(conn))
        try:
            res = await complete(conn, c.workspace_id, "classify", system, "Facts:\n" + facts, schema=BRIEF_SCHEMA, max_tokens=800)
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or use your Claude through MCP.")
        await conn.execute("update crm.accounts set ai_summary = %s, next_step = %s where id = %s",
                           (res.data["summary"], res.data["next_step"], account_id))
    return res.data


COMPOSE_SCHEMA = {"type": "object", "properties": {
    "channel": {"type": "string", "enum": ["email", "linkedin_note", "linkedin_comment", "x_reply", "reddit_comment",
                                           "hn_comment", "so_answer", "github_comment", "devto_comment", "youtube_comment"]},
    "reason": {"type": "string"},
    "person_id": {"type": "string"},
    "subject": {"type": "string"},
    "body": {"type": "string"},
    "signal_ids_used": {"type": "array", "items": {"type": "string"}}},
    "required": ["channel", "reason", "person_id", "subject", "body", "signal_ids_used"], "additionalProperties": False}

COMPOSE_RULES = """You recommend how to reach one account and write the message.
Pick the channel that fits the evidence: reply publicly where they asked a question, a LinkedIn note when there is a
warm connection or no email, email when a verified email exists, an event follow-up when they attended an event.
Write from the account's own signals (the issue they filed, the post they wrote, the job they posted). Short, specific,
human, one clear ask, no hype, no claims about the industry, only what the product actually does.
"reason": one line on why this channel. "person_id": the person to contact (empty if a public reply).
"subject": for email only, else empty. "signal_ids_used": ids of the signals you relied on."""


class ComposeIn(BaseModel):
    person_id: UUID | None = None
    channel: str | None = None


@router.post("/accounts/{account_id}/compose")
async def compose(account_id: UUID, body: ComposeIn, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        _, facts = await _account_facts(conn, account_id)
        hint = ""
        if body.person_id:
            hint += f"\nContact this person: {body.person_id}"
        if body.channel:
            hint += f"\nUse this channel: {body.channel}"
        try:
            res = await complete(conn, c.workspace_id, "draft", COMPOSE_RULES + "\n\n" + await company_context(conn),
                                 "Facts:\n" + facts + hint, schema=COMPOSE_SCHEMA, max_tokens=1500)
        except NoModelConfigured:
            raise HTTPException(409, "No AI model is connected. Add a model key in Settings, or use your Claude through MCP.")
        d = res.data
        pid = d.get("person_id") or None
        if pid and not await fetch_one(conn, "select 1 from crm.people where id::text = %s and account_id = %s", (pid, account_id)):
            pid = None
        mid = await scalar(conn, """insert into engage.messages (workspace_id, purpose, channel, account_id, person_id, subject, body,
                                    recommended_reason, model, created_via) values (%s,'outreach',%s,%s,%s,%s,%s,%s,%s,'warmgraph_ai') returning id""",
                           (c.workspace_id, d["channel"], account_id, pid, d.get("subject") or None, d["body"], d["reason"], res.model))
        for sid in d.get("signal_ids_used", []):
            if await fetch_one(conn, "select 1 from signals.signals where id::text = %s", (sid,)):
                await conn.execute("insert into engage.message_facts (workspace_id, message_id, fact_kind, ref_id) values (%s,%s,'signal',%s) on conflict do nothing",
                                   (c.workspace_id, mid, sid))
    return {"id": mid, **d, "person_id": pid}


# ─────────────────────────────────────────────────────────── messages

SUPPRESS_SQL = """select case
  when exists (select 1 from crm.do_not_contact where lower(email) = lower(%(email)s) or lower(domain) = split_part(lower(%(email)s), '@', 2)) then 'on the do-not-contact list'
  when split_part(lower(%(email)s), '@', 2) = (select lower(domain) from core.workspaces where id = core.current_workspace()) then 'own domain'
  when split_part(lower(%(email)s), '@', 2) like '%%.edu' then '.edu address'
  when exists (select 1 from engage.messages m join crm.people p on p.id = m.person_id
               where lower(p.email) = lower(%(email)s) and m.channel = 'email' and m.status = 'sent') then 'already emailed'
  else null end as reason"""


class MessagePatch(BaseModel):
    body: str | None = None
    subject: str | None = None
    status: Literal["draft", "approved", "skipped"] | None = None


@router.patch("/messages/{message_id}")
async def update_message(message_id: UUID, p: MessagePatch, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        m = await fetch_one(conn, "select body from engage.messages where id = %s", (message_id,))
        if not m:
            raise HTTPException(404, "Message not found")
        if p.body is not None and p.body != m["body"]:
            await conn.execute("insert into engage.message_versions (workspace_id, message_id, body, edited_by) values (%s,%s,%s,%s)",
                               (c.workspace_id, message_id, m["body"], c.user_id))
        fields = {k: v for k, v in p.model_dump().items() if v is not None}
        if fields:
            await conn.execute(f"update engage.messages set {', '.join(f'{k} = %s' for k in fields)} where id = %s",
                               (*fields.values(), message_id))
    return {"updated": True}


class SendIn(BaseModel):
    draft_only: bool = False


@router.post("/messages/{message_id}/send")
async def send_message(message_id: UUID, body: SendIn, c: Ctx = Context):
    """Email goes through the user's Gmail. Other channels are copied and posted by a person, then marked sent."""
    c.need("publish")
    async with tenant(c.workspace_id, c.user_id) as conn:
        m = await fetch_one(conn, """select m.*, m.channel::text ch, p.email, p.full_name from engage.messages m
                                     left join crm.people p on p.id = m.person_id where m.id = %s""", (message_id,))
        if not m:
            raise HTTPException(404, "Message not found")
        if m["ch"] != "email":
            raise HTTPException(400, "Only email is sent from Warmgraph. Copy the text, post it, then mark it sent.")
        if c.user_id is None:   # API key / MCP: respect the approval policy
            pol = await fetch_one(conn, "select auto_approve from company.approval_policies where action = 'send_email'")
            if not (pol and pol["auto_approve"]):
                await conn.execute("update engage.messages set status = 'approved' where id = %s", (message_id,))
                return {"queued_for_approval": True}
        if not m["email"]:
            raise HTTPException(400, "This person has no email address.")
        reason = (await fetch_one(conn, SUPPRESS_SQL, {"email": m["email"]}))["reason"]
        if reason:
            raise HTTPException(409, f"Not sent: {reason}.")
        try:
            res = await gmail.send(conn, m["email"], m["subject"] or "", m["body"], draft_only=body.draft_only)
        except gmail.GmailNotConnected as e:
            raise HTTPException(409, str(e))
        await conn.execute("""update engage.messages set status = %s, sent_at = case when %s then null else now() end,
                              gmail_thread_id = %s where id = %s""",
                           ("approved" if body.draft_only else "sent", body.draft_only, res["thread_id"], message_id))
        if not body.draft_only and m["account_id"]:
            await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, actor_user_id, summary, ref_table, ref_id)
                                  values (%s,%s,%s,'email_out',now(),%s,%s,'engage.messages',%s)""",
                               (c.workspace_id, m["account_id"], m["person_id"], c.user_id, m["subject"] or "Email", message_id))
            await conn.execute("update crm.accounts set last_touch_at = now(), stage = case when stage = 'to_reach' then 'reached' else stage end where id = %s",
                               (m["account_id"],))
    return {"sent": not body.draft_only, "drafted_in_gmail": body.draft_only}


@router.post("/messages/{message_id}/mark-sent")
async def mark_sent(message_id: UUID, c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if c.user_id is None:   # API key / MCP: a public reply counts as posted only if post_reply is auto-approved
            pre = await fetch_one(conn, "select channel::text ch, signal_id from engage.messages where id = %s", (message_id,))
            if pre and (pre["signal_id"] or pre["ch"] not in ("email", "linkedin_note")):
                pol = await fetch_one(conn, "select auto_approve from company.approval_policies where action = 'post_reply'")
                if not (pol and pol["auto_approve"]):
                    return {"queued_for_approval": True}
        m = await fetch_one(conn, """update engage.messages set status = 'sent', sent_at = now() where id = %s
                                     returning account_id, person_id, channel::text, signal_id""", (message_id,))
        if not m:
            raise HTTPException(404, "Message not found")
        if m["signal_id"]:
            await conn.execute("update signals.signals set status = 'engaged', engaged_on = current_date, engaged_by = %s where id = %s",
                               (c.user_id, m["signal_id"]))
        if m["account_id"]:
            kind = "linkedin_note" if m["channel"].startswith("linkedin") else ("email_out" if m["channel"] == "email" else "public_reply")
            await conn.execute("""insert into crm.activities (workspace_id, account_id, person_id, type, occurred_at, actor_user_id, summary, ref_table, ref_id)
                                  values (%s,%s,%s,%s,now(),%s,%s,'engage.messages',%s)""",
                               (c.workspace_id, m["account_id"], m["person_id"], kind, c.user_id, f"Sent via {m['channel']}", message_id))
            await conn.execute("update crm.accounts set last_touch_at = now(), stage = case when stage = 'to_reach' then 'reached' else stage end where id = %s",
                               (m["account_id"],))
    return {"updated": True}


@router.post("/accounts/sync-gmail")
async def sync_gmail(c: Ctx = Context):
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        try:
            n = await gmail.sync_account_threads(conn, c.workspace_id)
        except gmail.GmailNotConnected as e:
            raise HTTPException(409, str(e))
    return {"new_messages": n}


class OutreachDraftIn(BaseModel):
    channel: Literal["email", "linkedin_note", "linkedin_comment", "x_reply", "reddit_comment", "hn_comment",
                     "so_answer", "github_comment", "devto_comment", "youtube_comment"]
    body: str
    reason: str = ""
    person_id: UUID | None = None
    subject: str | None = None


@router.post("/mcp/accounts/{account_id}/outreach")
async def save_outreach_draft(account_id: UUID, d: OutreachDraftIn, c: Ctx = Context):
    """Outreach written elsewhere (e.g. the customer's Claude through MCP) saved as a draft for a person to send."""
    c.need("draft")
    async with tenant(c.workspace_id, c.user_id) as conn:
        if not await fetch_one(conn, "select 1 from crm.accounts where id = %s", (account_id,)):
            raise HTTPException(404, "Account not found")
        mid = await scalar(conn, """insert into engage.messages (workspace_id, purpose, channel, account_id, person_id, subject, body,
                                    recommended_reason, created_via) values (%s,'outreach',%s,%s,%s,%s,%s,%s,%s) returning id""",
                           (c.workspace_id, d.channel, account_id, d.person_id, d.subject, d.body, d.reason,
                            "mcp" if c.user_id is None else "app"))
    return {"id": mid}
