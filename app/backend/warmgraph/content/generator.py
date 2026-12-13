"""Post generator following the post-* skills: fact sheet first, then two hooks/titles, the body and counts.

The fact sheet is built here from approved claims, standard lines, the topic's links and core message, and the
person's own source text. The model may only use fact-sheet rows; the draft is checked against the sheet
(numbers and links not on it are flagged) before it is saved.
"""

from __future__ import annotations

import re
from typing import Any

from psycopg import AsyncConnection

from ..db import fetch, fetch_one
from .links import KINDS, post_now_url

LINKEDIN_CUT = 210
X_LIMIT = 280
X_LINK = 23
TWO_TITLES = {"reddit", "hacker_news", "youtube", "devto", "hashnode"}


# ─────────────────────────────────────────────────────────── fact sheet

async def build_fact_sheet(conn: AsyncConnection, topic: dict | None, source_text: str, extra_source: str = "") -> list[dict]:
    rows: list[dict] = []

    def add(claim: str | None, source: str) -> None:
        claim = (claim or "").strip()
        if claim and not any(r["claim"] == claim for r in rows):
            rows.append({"id": f"F{len(rows) + 1}", "claim": claim, "source": source})

    for c in await fetch(conn, """select c.text, c.number, s.url from company.claims c
                                  left join research.sources s on s.id = c.source_id where c.approved order by c.created_at"""):
        add(c["text"] + (f" ({c['number']})" if c["number"] and c["number"] not in c["text"] else ""), c["url"] or "Approved claim")
    for s in await fetch(conn, "select topic, text from company.standard_lines order by topic"):
        add(s["text"], f"Standard line: {s['topic']}")
    if topic:
        add(topic.get("core_message"), f"Core message of “{topic['title']}”")
        for kind in KINDS:
            url = topic.get(f"{kind}_url")
            if url:
                add(f"{kind.capitalize() if kind != 'doc' else 'Doc'} link: {url}",
                    f"Topic link ({'live' if topic.get(f'{kind}_live') else 'not live yet'})")
        if topic.get("pain_id"):
            p = await fetch_one(conn, """select p.name, p.fit_reason, f.our_answer from research.pains p
                                         left join research.pain_fixes f on f.pain_id = p.id where p.id = %s""", (topic["pain_id"],))
            if p:
                add(f"The problem: {p['name']}", "Market map: developer problems")
                add(p["our_answer"], "Market map: how the product answers it")
        if topic.get("use_case_id"):
            u = await fetch_one(conn, "select name, job from research.use_cases where id = %s", (topic["use_case_id"],))
            if u:
                add(f"The use case: {u['name']}" + (f" ({u['job']})" if u["job"] else ""), "Market map: use cases")
    for para in [p.strip() for p in re.split(r"\n\s*\n", source_text or "") if p.strip()][:12]:
        add(para[:1200], "Source text you gave")
    if extra_source:
        add(extra_source[:1200], "Selected source")
    return rows


# ─────────────────────────────────────────────────────────── checks and counts

_URL = re.compile(r"https?://[^\s)>\]]+")
_NUM = re.compile(r"(?<![\w.])\d[\d,.]*(?:\s?(?:%|x|ms|s|MB|MiB|GB|GiB|k|K|M)(?![A-Za-z]))?")


def _nums(text: str) -> set[str]:
    text = _URL.sub(" ", text or "")
    out = set()
    for m in _NUM.finditer(text):
        n = re.sub(r"[^\d.]", "", m.group(0)).rstrip(".")
        has_unit = bool(re.search(r"[%xa-zA-Z]$", m.group(0).strip()))
        if n and (len(n) > 1 or has_unit):             # bare single digits (list numbers, "2 options") don't count
            out.add(n)
    return out


def validate_against_facts(body: str, facts: list[dict], used_ids: list[str] | None = None) -> list[str]:
    """Lines the reviewer must check: numbers, links and fact ids that aren't on the fact sheet."""
    issues: list[str] = []
    sheet = " ".join(f"{f['claim']} {f.get('source', '')}" for f in facts)
    sheet_nums, sheet_urls = _nums(sheet), {u.rstrip("/.,") for u in _URL.findall(sheet)}
    for n in sorted(_nums(body) - sheet_nums):
        issues.append(f"The number {n} isn't on the fact sheet.")
    for u in sorted({u.rstrip('/.,') for u in _URL.findall(body or "")} - sheet_urls):
        issues.append(f"The link {u} isn't one of the topic's links.")
    known = {f["id"] for f in facts}
    for i in used_ids or []:
        if i not in known:
            issues.append(f"The draft cites {i}, which isn't on the fact sheet.")
    return issues


def x_length(text: str) -> int:
    return len(_URL.sub("x" * X_LINK, text or ""))


def counts(platform: str, body: str, title: str = "") -> dict:
    body = body or ""
    out: dict[str, Any] = {"total": len(body)}
    if platform == "linkedin":
        hook = re.split(r"\n\s*\n", body.strip(), maxsplit=1)[0] if body.strip() else ""
        out.update({"hook": len(hook), "hook_fits": len(hook) <= LINKEDIN_CUT, "ideal": [1300, 2000], "limit": 3000,
                    "before_cut": body[:LINKEDIN_CUT]})
    elif platform == "x":
        posts = [p.strip() for p in re.split(r"^\s*---\s*$", body, flags=re.M) if p.strip()]
        out["posts"] = [{"n": i + 1, "chars": x_length(p), "fits": x_length(p) <= X_LIMIT} for i, p in enumerate(posts)]
        out["limit"] = X_LIMIT
    elif platform == "hacker_news":
        out.update({"title": len(title), "title_fits": len(title) <= 80})
    elif platform == "youtube":
        out.update({"title": len(title), "title_fits": len(title) <= 60})
    return out


# ─────────────────────────────────────────────────────────── prompt per platform

SHAPES = {
    "linkedin": ("A LinkedIn company-page post. Two hook options for the first ~210 characters (the problem or a real use case, "
                 "in the words of the people who have it; no links or hashtags in the hook). Body: problem in 2-3 short sentences, "
                 "a pull-in lead line, 3-5 lines on what the product does each starting with an icon, labelled links, a follow line "
                 "or a specific question, hashtags at the end. Total ideally 1,300-2,000 characters. Also write the 'links in the "
                 "first comment' variant: the same body with the links replaced by 'Links in the first comment 👇', plus that comment."),
    "x": ("An X thread of 3-6 posts separated by a line containing only ---. Post 1 stands alone (hook, no link). One point per "
          "post. The last post carries the labelled links, the follow line with the plain @handle if known, and 3-4 hashtags. "
          "Each post ≤ 280 characters, every link counts as 23. Two options for post 1 as the hooks."),
    "reddit": ("A Reddit text post. Two factual titles (no clickbait, no emoji). Body in this order: disclosure line ('I work at "
               "<company> (we build <product>).'), the value with specifics from the fact sheet, the link once and labelled, an "
               "honest limit, a discussion question the subreddit can answer from experience."),
    "hacker_news": ("A Hacker News submission. Two plain technical titles ≤ 80 characters ('Show HN: ' only if people can run it "
                    "now). The URL is the thing itself (repo or blog), never a landing page. The body is the FIRST COMMENT: who we "
                    "are (disclosure) → what it is → why we built it → how it works → limits → one specific feedback ask. "
                    "The poster rewrites it in their own words."),
    "stack_overflow": ("A RESEARCH BRIEF for a person who will write the answer themselves (Stack Overflow bans AI-written answers). "
                       "Never paste-ready answer text. Sections: Matches because, Direct answer (one line), Steps with code or "
                       "config to test (state the version), Why it works, Watch for, Optional further reading (only a runnable "
                       "example), Disclosure line. Hooks: two one-line summaries of the direct answer."),
    "devto": ("A dev.to (or Hashnode) cross-post of the blog: front matter (title, published: false, description, ≤ 4 tags, "
              "canonical_url = the blog URL, series), then problem → steps with real code → result → limits → try it, ending "
              "'Originally published on <company blog>'. Two plain titles saying what the reader will do."),
    "youtube": ("A YouTube title and description. Two titles ≤ 60 characters stating the outcome. Description: first two lines "
                "repeat the hook, what this video shows (this video only), a Chapters placeholder the person fills from the "
                "transcript (never invent timestamps), labelled links, series line, 3 hashtags."),
    "github": ("A GitHub README section or release note for the use case: what the tests measure, the problems table, results in "
               "plain sentences, how to run it. Two title options."),
    "web": ("A blog outline and draft for the company website: three title options pattern 'How <product> keeps <the exact issue> "
            "in check' (two are returned as hooks), a one-paragraph subtitle (issue volume analysed → what engineers face → how "
            "the product kept it under control with 2-3 numbers), problem cards, How we measured, one section per problem "
            "opening with its result, Run it yourself. Every number from the fact sheet."),
}
SHAPES["hashnode"] = SHAPES["devto"]

GEN_SCHEMA = {"type": "object", "properties": {
    "hooks": {"type": "array", "items": {"type": "string"}},
    "recommended": {"type": "integer"},
    "why_recommended": {"type": "string"},
    "title": {"type": "string"},
    "body": {"type": "string"},
    "first_comment": {"type": "string"},
    "variant_body": {"type": "string"},
    "facts_used": {"type": "array", "items": {"type": "string"}},
    "target_suggestion": {"type": "string"}},
    "required": ["hooks", "recommended", "title", "body", "facts_used"], "additionalProperties": False}


def system_prompt(platform: str, rules: list[dict], facts: list[dict], context: str) -> str:
    sheet = "\n".join(f"{f['id']} | {f['claim']} | {f['source']}" for f in facts) or "(empty)"
    return (
        "You draft one post for one platform for a company, following its playbook and the platform's skill exactly.\n"
        "FACT SHEET RULE: every sentence must map to a fact-sheet row below; anything that doesn't is cut, not softened. "
        "Never invent features, numbers, outcomes, customers or what a video or demo shows. Use links only from the fact "
        "sheet, typed exactly. List the ids of the rows you used in facts_used.\n"
        "Cut on sight: industry-wide claims, assumptions about what other teams do, competitor claims without a sourced fair "
        "comparison, unsourced superlatives, hype words, filler framing, personal names for end customers.\n"
        f"Shape: {SHAPES.get(platform, SHAPES['linkedin'])}\n"
        f"Return exactly {3 if platform == 'web' else 2} options in hooks"
        f"{' (they are titles)' if platform in TWO_TITLES or platform == 'web' else ''}, the index of the one you recommend "
        "and why. title = the recommended title (or a short internal title for LinkedIn/X). body = exactly what gets published "
        "(for Stack Overflow: the brief; for Hacker News: the first comment).\n\n"
        "Playbook:\n" + "\n".join(f"- [{r['section']}{'/' + r['platform'] if r.get('platform') else ''}] {r['rule']}"
                                  + (f" Good: {r['good_example']}" if r.get("good_example") else "")
                                  + (f" Avoid: {r['bad_example']}" if r.get("bad_example") else "") for r in rules)
        + f"\n\nFact sheet (id | claim we may make | source):\n{sheet}\n\n{context}")


def rules_platform(platform: str) -> str:
    return "devto" if platform == "hashnode" else platform


async def playbook_for(conn: AsyncConnection, platform: str) -> list[dict]:
    return await fetch(conn, """select section::text, platform::text, rule, good_example, bad_example from company.playbook_rules
                                where active and section <> 'replies' and (platform is null or platform = %s)
                                order by section, platform nulls first, position""", (rules_platform(platform),))


def shape_result(platform: str, data: dict, facts: list[dict], link: str | None) -> dict:
    """Turn the model's answer into what is saved: title, body, hooks (+ variants), used fact sheet, checks."""
    hooks_in = [h.strip() for h in data.get("hooks") or [] if h and h.strip()]
    rec = data.get("recommended") if isinstance(data.get("recommended"), int) and 0 <= data["recommended"] < len(hooks_in) else 0
    kind = "title" if platform in TWO_TITLES or platform == "web" else "hook"
    hooks: list[dict] = [{"kind": kind, "text": h, "chars": len(h), "recommended": i == rec,
                          **({"why": data.get("why_recommended")} if i == rec and data.get("why_recommended") else {})}
                         for i, h in enumerate(hooks_in)]
    if platform == "linkedin" and data.get("variant_body"):
        hooks.append({"kind": "variant", "label": "Links in the first comment", "body": data["variant_body"],
                      "first_comment": data.get("first_comment") or ""})
    if platform == "hacker_news":
        hooks.append({"kind": "post_now", "label": "Submit on Hacker News", "url": post_now_url("hacker_news", data.get("title"), link)})
    used = set(data.get("facts_used") or [])
    sheet = [{"claim": f["claim"], "source": f["source"], "id": f["id"], "used": f["id"] in used} for f in facts]
    issues = validate_against_facts(data.get("body", "") + "\n" + (data.get("variant_body") or "") + "\n" + (data.get("first_comment") or ""),
                                    facts, list(used))
    title = (data.get("title") or (hooks_in[rec] if hooks_in else "")).strip()
    return {"title": title, "body": data.get("body", ""), "hooks": hooks, "fact_sheet": sheet, "issues": issues,
            "counts": counts(platform, data.get("body", ""), title), "target_suggestion": data.get("target_suggestion")}
