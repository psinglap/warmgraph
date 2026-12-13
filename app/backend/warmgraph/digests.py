"""Daily digests: morning engagement, live signals, live today.

Each is written once per day to analytics.digests and, when Slack is connected, posted once to the
chosen channel. Wording follows the routines: posts, conversations and drafts, never "cards" or "rows".
"""

from __future__ import annotations

from datetime import date
from uuid import UUID

import httpx

from .config import settings
from .crypto import unseal
from .db import fetch, fetch_one, tenant

PLATFORM_LABEL = {"x": "X", "linkedin": "LinkedIn", "reddit": "Reddit", "hacker_news": "Hacker News",
                  "stack_overflow": "Stack Overflow", "github": "GitHub", "devto": "dev.to", "hashnode": "Hashnode",
                  "youtube": "YouTube", "rss": "Blog", "luma": "Luma", "web": "Web", "email": "Email"}


def label(p: str) -> str:
    return PLATFORM_LABEL.get(p, p)


def delta(n: int | None) -> str:
    n = int(n or 0)
    return f"▲ +{n:,}" if n > 0 else "±0"


async def morning_text(conn) -> str:
    today = date.today()
    rows = await fetch(conn, "select platform::text, live_posts, impressions, reactions, comments, d_impressions, d_reactions from analytics.platform_daily where date = %s", (today,))
    tot_imp = sum(r["impressions"] or 0 for r in rows)
    d_imp = sum(r["d_impressions"] or 0 for r in rows)
    live = sum(r["live_posts"] or 0 for r in rows)
    pipe = {r["status"]: r["n"] for r in await fetch(conn, "select status::text, count(*)::int n from content.posts where status <> 'published' group by 1")}
    last24 = await fetch(conn, """select platform::text, coalesce(live_url, '') url from content.posts
                                  where status = 'published' and published_at > now() - interval '24 hours'""")
    failed = await fetch(conn, "select platform::text, title from content.posts where status = 'failed'")
    lines = [f"📊 *Daily digest · {today.strftime('%a %-d %b')}*",
             f"{tot_imp:,} impressions ({delta(d_imp)} since yesterday) across {live} live posts"]
    for r in sorted(rows, key=lambda r: -(r["d_impressions"] or 0)):
        lines.append(f"• *{label(r['platform'])}*: {r['impressions'] or 0:,} impressions ({delta(r['d_impressions'])}), {r['reactions'] or 0} reactions")
    lines.append("*🆕 Posted in the last 24 h:* " + (" · ".join(f"<{p['url']}|{label(p['platform'])}>" if p["url"] else label(p["platform"]) for p in last24) or "nothing new"))
    lines.append(f"*⏳ Up next:* {pipe.get('scheduled', 0)} scheduled · {pipe.get('ready', 0)} ready to go live · "
                 f"{pipe.get('in_review', 0)} in review · {pipe.get('changes_needed', 0)} changes needed · {pipe.get('draft', 0)} drafts")
    if failed:
        lines.append("*⚠️ Failed to post:* " + " · ".join(f"{label(f['platform'])}: {f['title'][:50]}" for f in failed))
    lines.append(f"👉 <{settings().web_url}/content|Open the content board>")
    return "\n".join(lines)


def draft_line(new: list[dict]) -> str:
    n = sum(1 for s in new if s.get("has_draft"))
    if n == len(new):
        return " Each has a draft reply: edit it, post it yourself, then mark it engaged."
    return (f" {n} of {len(new)} have a draft reply; the rest still need one. "
            "Edit the draft, post it yourself, then mark it engaged.")


async def signals_text(conn) -> str:
    today = date.today()
    run = await fetch_one(conn, "select id, tags_searched, phrases_searched from signals.runs where finished_at is not null order by started_at desc limit 1")
    new = await fetch(conn, """select s.id, s.platform::text, s.title, s.link, s.engagement_text, s.relevance::text, s.suggested_action::text,
                               exists (select 1 from engage.messages m where m.signal_id = s.id and m.purpose = 'signal_reply') has_draft
                               from signals.signals s where s.found_at::date = %s order by (s.relevance = 'high') desc, s.found_at desc""", (today,))
    engaged = await fetch(conn, "select platform::text, title, link from signals.signals where engaged_on = %s", (today,))
    pending_q = "from signals.signals where status in ('new','drafted') and found_at::date < %s"
    pending = await fetch(conn, f"""select id, platform::text, title, link, relevance::text, status::text,
                                    (current_date - found_at::date) age,
                                    greatest(0, (expires_at::date - current_date)) expires_in {pending_q}
                                    order by found_at limit 8""", (today,))
    pend = await fetch_one(conn, f"select count(*)::int n, count(*) filter (where status = 'drafted')::int d {pending_q}", (today,))
    # Every source checked today: failed ones are named as failed, quiet ones as quiet (never one for the other).
    sources = await fetch(conn, """select rs.platform::text, bool_and(rs.status = 'failed') failed, sum(rs.kept)::int kept
                                   from signals.run_sources rs join signals.runs r on r.id = rs.run_id
                                   where r.started_at::date = %s group by 1 order by 1""", (today,))
    failed = [x for x in sources if x["failed"]]
    quiet = [x for x in sources if not x["failed"] and not x["kept"] and x["platform"] != "rss"]
    web = settings().web_url
    lines = [f"📡 *Live signals · {today.strftime('%a %-d %b')}*",
             f"*🆕 New today: {len(new)} conversations*" + (f" (searched {run['phrases_searched']} phrases from {run['tags_searched']} tags)" if run else "")
             + "." + (draft_line(new) if new else " Nothing worth engaging today.")]
    for rel, icon in (("high", "🔴 High"), ("medium", "🟡 Medium")):
        group = [s for s in new if s["relevance"] == rel]
        if group:
            lines.append(f"*{icon}*")
            lines += [f"• *{label(s['platform'])}* · <{s['link']}|{s['title'][:80]}> ({s['engagement_text'] or ''}) · *{(s['suggested_action'] or 'reply').title()}* · <{web}/signals?id={s['id']}|draft>" for s in group]
    lines += [f"{label(x['platform'])}: nothing worth engaging today." for x in quiet]
    lines += [f"⚠️ {label(f['platform'])} check failed today." for f in failed]
    lines.append(f"*✅ Engaged since yesterday: {len(engaged)}*" + ("" if engaged else " (none yet)"))
    lines += [f"• *{label(e['platform'])}* · <{e['link']}|{e['title'][:70]}>" for e in engaged]
    n_pend, n_drafted = pend["n"], pend["d"]
    lines.append(f"*⏳ Still pending: {n_pend}*" + (f" ({n_drafted} drafted · {n_pend - n_drafted} not started)" if n_pend else " (nothing pending 🎉)"))
    lines += [f"• {'🔴' if p['relevance'] == 'high' else '🟡'} *{label(p['platform'])}* · <{p['link']}|{p['title'][:60]}> · {p['age']}d old · "
              + ("Drafted" if p["status"] == "drafted" else (f"Not started, expires in {p['expires_in']} d" if p["expires_in"] else "Not started, expires today"))
              + f" · <{web}/signals?id={p['id']}|draft>" for p in pending]
    if n_pend > len(pending):
        lines.append(f"+{n_pend - len(pending)} more in the inbox")
    lines.append(f"<{web}/signals|Open the signals inbox>")
    return "\n".join(lines)[:3500]


async def live_today_text(conn) -> str:
    today = date.today()
    live = await fetch(conn, """select p.platform::text, p.title, coalesce(p.live_url,'') url, coalesce(m.impressions,0) imp
                                from content.posts p left join analytics.post_metrics_daily m on m.post_id = p.id and m.date = %s
                                where p.status = 'published' and p.published_at::date = %s""", (today, today))
    failed = await fetch(conn, "select platform::text, title from content.posts where status = 'failed' and updated_at::date = %s", (today,))
    lines = [f"🎉 *Live today · {today.strftime('%a %-d %b')}*"]
    if live:
        lines.append(f"*{len(live)} post{'s' if len(live) != 1 else ''} went live today*")
        lines += [f"• *{label(p['platform'])}* · <{p['url']}|{p['title'][:70]}>" + (f" · {p['imp']:,} impressions so far" if p["imp"] else "") for p in live]
    else:
        lines.append("Nothing went live today.")
    lines.append("❌ Failed today: " + ", ".join(f"{label(f['platform'])} · {f['title'][:50]}" for f in failed) if failed else "Nothing failed today ✅")
    return "\n".join(lines)


BUILDERS = {"morning": morning_text, "signals": signals_text, "live_today": live_today_text}


async def send(workspace_id: UUID | str, kind: str) -> dict:
    """Build and (once per day) post a digest. Returns {text, status}."""
    async with tenant(workspace_id) as conn:
        existing = await fetch_one(conn, "select status::text, text from analytics.digests where kind = %s and date = current_date", (kind,))
        if existing and existing["status"] == "sent":
            return {"status": "already sent today", "text": existing["text"]}
        text = await BUILDERS[kind](conn)
        dest = await fetch_one(conn, """select d.channel_id, c.secret_encrypted from integrations.slack_destinations d
                                        join integrations.connections c on c.id = d.connection_id
                                        where d.purpose = %s and c.status = 'active'""", (kind,))
        status, ts, err = "preview", None, None
        if dest:
            token = unseal(dest["secret_encrypted"]).get("bot_token") or settings().slack_bot_token
            try:
                async with httpx.AsyncClient(timeout=20) as http:
                    r = (await http.post("https://slack.com/api/chat.postMessage", headers={"Authorization": f"Bearer {token}"},
                                         json={"channel": dest["channel_id"], "text": text, "unfurl_links": False, "unfurl_media": False})).json()
                status, ts, err = ("sent", r.get("ts"), None) if r.get("ok") else ("failed", None, r.get("error"))
            except httpx.HTTPError as e:
                status, err = "failed", str(e)
        await conn.execute("""insert into analytics.digests (workspace_id, kind, date, text, slack_channel_id, slack_ts, status)
                              values (%s,%s,current_date,%s,%s,%s,%s)
                              on conflict (workspace_id, kind, date) do update set text = excluded.text,
                                slack_ts = excluded.slack_ts, status = excluded.status""",
                           (workspace_id, kind, text, dest and dest["channel_id"], ts, status))
    return {"status": status, "text": text, "error": err}
