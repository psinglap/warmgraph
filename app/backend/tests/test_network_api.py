"""Warm network through the API against the local Postgres: import, review, counts, warm paths, account filter."""

import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from warmgraph.api.main import app
from warmgraph.config import settings

INTERNAL = {"X-Internal-Secret": settings().internal_secret}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("delete from core.workspaces where slug ~ '^netw-'")
        conn.execute("delete from core.users where email like '%@nettest.dev'")


def login(client, email):
    r = client.post("/v1/auth/session", json={"email": email}, headers=INTERNAL)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def H(token, ws):
    return {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws}


HEAD = "First Name,Last Name,URL,Email Address,Company,Position,Connected On\n"
PREAMBLE = 'Notes:\n"When exporting your connection data, you may notice that some of the email addresses are missing."\n\n'


def test_import_review_counts(client):
    tag = uuid.uuid4().hex[:6]
    ta, tb = login(client, f"ana-{tag}@nettest.dev"), login(client, f"ben-{tag}@nettest.dev")
    ws = client.post("/v1/workspaces", json={"website_url": f"https://netw-{tag}.dev"}, headers={"Authorization": f"Bearer {ta}"}).json()["id"]
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        uid_b = conn.execute("select id from core.users where email = %s", (f"ben-{tag}@nettest.dev",)).fetchone()[0]
        conn.execute("insert into core.workspace_members (workspace_id, user_id, role) values (%s,%s,'member')", (ws, uid_b))

    north = client.post("/v1/accounts", headers=H(ta, ws), json={"name": "Northwind", "domain": f"northwind-{tag}.example"}).json()["id"]
    acme = client.post("/v1/accounts", headers=H(ta, ws), json={"name": "Acme"}).json()["id"]
    lonely = client.post("/v1/accounts", headers=H(ta, ws), json={"name": "Umbrella"}).json()["id"]

    li = lambda s: f"https://www.linkedin.com/in/{s}-{tag}"  # noqa: E731
    csv_a = PREAMBLE + HEAD + (
        f"Cara,Diaz,{li('cara')},cara-{tag}@northwind.example,Northwind,CTO,12 Mar 2024\n"
        f"Dan,Ek,{li('dan')},,Northwind Traders Ltd,Software Engineer,01 Jan 2023\n"
        f"Eve,Fox,{li('eve')},,Acme Bank of Ohio,Teller,01 Jan 2023\n"
        f"Gus,Ho,{li('gus')},,,Student,01 Jan 2023\n"
        f"Ivy,Jo,{li('ivy')},,Other Co,Engineer,01 Jan 2023\n")
    r = client.post("/v1/network/import", headers=H(ta, ws), json={"csv": csv_a})
    assert r.status_code == 200, r.text
    res = r.json()
    assert res["rows"] == 5 and res["kept"] == 4 and res["dropped_no_company"] == 1
    assert res["people_new"] == 4 and res["matched"] == 3 and res["to_review"] == 3

    # Ben knows Cara too
    r = client.post("/v1/network/import", headers=H(tb, ws), json={"csv": HEAD + f"Cara,Diaz,{li('cara')},,Northwind,CTO,02 Feb 2024\n"})
    assert r.json()["people_new"] == 0 and r.json()["people_updated"] == 1 and r.json()["to_review"] == 0

    # nothing is shown before review
    s = client.get("/v1/network", headers=H(ta, ws)).json()
    assert s["accounts"] == [] and s["to_review"] == 3 and {a["name"] for a in s["no_path"]} >= {"Northwind", "Acme", "Umbrella"}

    pending = client.get("/v1/network/matches", headers=H(ta, ws)).json()
    assert all("email" not in m for m in pending)
    eve = next(m for m in pending if m["full_name"] == "Eve Fox")
    assert eve["account_id"] == acme and eve["exact"] is False and eve["flags"]
    good = [m["id"] for m in pending if m["account_id"] == north]
    assert len(good) == 2
    assert client.post("/v1/network/matches/review", headers=H(ta, ws), json={"ids": good, "status": "confirmed"}).json()["updated"] == 2
    client.post("/v1/network/matches/review", headers=H(ta, ws), json={"ids": [eve["id"]], "status": "rejected"})

    s = client.get("/v1/network", headers=H(ta, ws)).json()
    assert [a["name"] for a in s["accounts"]] == ["Northwind"]
    nw = s["accounts"][0]
    assert nw["total"] == 2 and sorted(x["n"] for x in nw["per_member"]) == [1, 2]
    assert [p["full_name"] for p in nw["top"]] == ["Cara Diaz", "Dan Ek"]          # CTO ranks first
    assert nw["top"][0]["several"] is True and s["known_to_several"] == 1
    assert "@" not in str(s)                                                       # no emails anywhere in the summary
    assert all("email" not in p for p in nw["top"])
    assert {a["name"] for a in s["no_path"]} >= {"Acme", "Umbrella"}

    # accounts list: network column + filter
    rows = {a["name"]: a for a in client.get("/v1/accounts", headers=H(ta, ws)).json()}
    assert rows["Northwind"]["network"] == 2 and rows["Acme"]["network"] == 0
    has = [a["name"] for a in client.get("/v1/accounts?network=has", headers=H(ta, ws)).json()]
    none = [a["name"] for a in client.get("/v1/accounts?network=none", headers=H(ta, ws)).json()]
    assert has == ["Northwind"] and "Northwind" not in none and "Umbrella" in none

    # account detail: warm paths ranked, kit links editable, CRM fields on people
    d = client.get(f"/v1/accounts/{north}", headers=H(ta, ws)).json()
    assert [w["full_name"] for w in d["warm_paths"]] == ["Cara Diaz", "Dan Ek"]
    assert len(d["warm_paths"][0]["known_by"]) == 2
    assert client.patch(f"/v1/accounts/{north}", headers=H(ta, ws), json={"slide_url": "ftp://x"}).status_code == 422
    client.patch(f"/v1/accounts/{north}", headers=H(ta, ws), json={"slide_url": "https://s.example/1", "kit_url": "https://k.example"})
    client.patch(f"/v1/accounts/{north}", headers=H(ta, ws), json={"kit_url": ""})
    d = client.get(f"/v1/accounts/{north}", headers=H(ta, ws)).json()
    assert d["slide_url"] == "https://s.example/1" and d["kit_url"] is None
    dan = next(p for p in d["people"] if p["full_name"] == "Dan Ek")
    r = client.patch(f"/v1/people/{dan['id']}", headers=H(ta, ws), json={
        "person_type": "engineer", "what_they_did": "Filed an issue about retries", "what_they_did_url": "https://github.com/x/y/issues/1",
        "first_step": "Answer the issue", "contact_first": True, "target_account_id": lonely, "linkedin_mark": "self"})
    assert r.status_code == 200, r.text
    lonely_d = client.get(f"/v1/accounts/{lonely}", headers=H(ta, ws)).json()
    p = next(p for p in lonely_d["people"] if p["full_name"] == "Dan Ek")
    assert p["contact_first"] and p["target_account_name"] == "Umbrella" and p["first_step"] == "Answer the issue"

    # a member can remove their own connections
    assert client.delete("/v1/network/mine", headers=H(tb, ws)).json()["removed"] == 1
    s = client.get("/v1/network", headers=H(ta, ws)).json()
    assert s["known_to_several"] == 0
