"""Gmail: send or draft outreach, and sync threads with accounts' domains into the timeline.

Tokens come from Google sign-in (the web app requests gmail.send + gmail.readonly) and are stored
sealed in integrations.connections (provider = 'gmail').
"""

from __future__ import annotations

import base64
from email.message import EmailMessage
from email.utils import parseaddr

import httpx
from psycopg import AsyncConnection

from ..config import settings
from ..crypto import seal, unseal
from ..db import fetch, fetch_one

API = "https://gmail.googleapis.com/gmail/v1/users/me"


class GmailNotConnected(RuntimeError):
    pass


async def _token(conn: AsyncConnection) -> tuple[str, dict]:
    row = await fetch_one(conn, """select id, secret_encrypted, external_account_id from integrations.connections
                                   where provider = 'gmail' and status = 'active' order by updated_at desc limit 1""")
    if not row:
        raise GmailNotConnected("Connect Gmail in Settings to send and sync email.")
    secret = unseal(row["secret_encrypted"])
    cid, csec = settings().google_client_id, settings().google_client_secret
    if secret.get("refresh_token") and cid and csec:
        async with httpx.AsyncClient(timeout=20) as http:
            r = await http.post("https://oauth2.googleapis.com/token", data={
                "client_id": cid, "client_secret": csec, "refresh_token": secret["refresh_token"], "grant_type": "refresh_token"})
            if r.status_code == 200:
                secret["access_token"] = r.json()["access_token"]
                await conn.execute("update integrations.connections set secret_encrypted = %s, last_ok_at = now() where id = %s",
                                   (seal(secret), row["id"]))
    if not secret.get("access_token"):
        raise GmailNotConnected("Gmail access expired. Reconnect Gmail in Settings.")
    return secret["access_token"], {"connection_id": row["id"], "email": row["external_account_id"]}


async def send(conn: AsyncConnection, to: str, subject: str, body: str, draft_only: bool = False) -> dict:
    token, meta = await _token(conn)
    msg = EmailMessage()
    msg["To"], msg["From"], msg["Subject"] = to, meta["email"], subject
    msg.set_content(body)
    raw = base64.urlsafe_b64encode(msg.as_bytes()).decode()
    async with httpx.AsyncClient(timeout=30, headers={"Authorization": f"Bearer {token}"}) as http:
        if draft_only:
            r = await http.post(f"{API}/drafts", json={"message": {"raw": raw}})
        else:
            r = await http.post(f"{API}/messages/send", json={"raw": raw})
        r.raise_for_status()
        d = r.json()
    return {"id": d.get("id"), "thread_id": (d.get("message") or d).get("threadId"), "connection_id": meta["connection_id"]}


async def sync_account_threads(conn: AsyncConnection, workspace_id, days: int = 180) -> int:
    """Pull recent threads with each account's domain into crm.email_threads and the timeline."""
    token, meta = await _token(conn)
    accounts = await fetch(conn, "select id, domain from crm.accounts where domain is not null")
    n = 0
    async with httpx.AsyncClient(timeout=30, headers={"Authorization": f"Bearer {token}"}) as http:
        for a in accounts:
            q = f"(from:@{a['domain']} OR to:@{a['domain']}) newer_than:{days}d"
            r = await http.get(f"{API}/threads", params={"q": q, "maxResults": 20})
            if r.status_code != 200:
                continue
            for t in r.json().get("threads", []):
                tr = await http.get(f"{API}/threads/{t['id']}", params={"format": "metadata",
                                    "metadataHeaders": ["From", "To", "Subject", "Date"]})
                if tr.status_code != 200:
                    continue
                msgs = tr.json().get("messages", [])
                if not msgs:
                    continue
                hdr = lambda m, k: next((h["value"] for h in m["payload"].get("headers", []) if h["name"] == k), "")
                subject = hdr(msgs[0], "Subject")
                thread_id = await fetch_one(conn, """
                    insert into crm.email_threads (workspace_id, connection_id, gmail_thread_id, account_id, subject, last_message_at)
                    values (%s,%s,%s,%s,%s, to_timestamp(%s / 1000.0))
                    on conflict (connection_id, gmail_thread_id) do update set last_message_at = excluded.last_message_at
                    returning id, (xmax = 0) as inserted""",
                    (workspace_id, meta["connection_id"], t["id"], a["id"], subject, int(msgs[-1].get("internalDate", 0))))
                for m in msgs:
                    sender = parseaddr(hdr(m, "From"))[1].lower()
                    direction = "out" if sender == (meta["email"] or "").lower() else "in"
                    ins = await fetch_one(conn, """
                        insert into crm.email_messages (workspace_id, thread_id, gmail_message_id, direction, from_addr, to_addrs, sent_at, snippet)
                        values (%s,%s,%s,%s,%s,%s, to_timestamp(%s / 1000.0), %s) on conflict do nothing returning id""",
                        (workspace_id, thread_id["id"], m["id"], direction, sender, [parseaddr(hdr(m, "To"))[1]],
                         int(m.get("internalDate", 0)), m.get("snippet", "")[:500]))
                    if ins:
                        await conn.execute("""insert into crm.activities (workspace_id, account_id, type, occurred_at, summary, ref_table, ref_id)
                                              values (%s,%s,%s, to_timestamp(%s / 1000.0), %s, 'crm.email_messages', %s)""",
                                           (workspace_id, a["id"], "email_out" if direction == "out" else "email_in",
                                            int(m.get("internalDate", 0)), subject or m.get("snippet", "")[:120], ins["id"]))
                        n += 1
            await conn.execute("""update crm.accounts set last_touch_at = (select max(occurred_at) from crm.activities
                                  where account_id = %s) where id = %s""", (a["id"], a["id"]))
    return n
