"""Market pages API (Problems & use cases, People, Distribution) against the local Postgres. No model calls."""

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
        conn.execute("delete from core.workspaces where slug ~ '^marketapi-'")
        conn.execute("delete from core.users where email like 'market-%@test.dev'")


def test_market_pages(client):
    tag = uuid.uuid4().hex[:6]
    tok = client.post("/v1/auth/session", json={"email": f"market-{tag}@test.dev", "name": "Owner"}, headers=INTERNAL).json()["token"]
    ws = client.post("/v1/workspaces", json={"website_url": f"https://marketapi-{tag}.com"}, headers={"Authorization": f"Bearer {tok}"}).json()["id"]
    H = {"Authorization": f"Bearer {tok}", "X-Workspace-Id": ws}
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        pain = conn.execute("insert into research.pains (workspace_id, key, name, fit) values (%s,'lag','Consumer lag','solved') returning id", (ws,)).fetchone()[0]
        conn.execute("insert into research.pain_fixes (workspace_id, pain_id, our_answer) values (%s,%s,'Keeps lag flat')", (ws, pain))
        conn.execute("insert into research.pain_counts (workspace_id, pain_id, source, year, count) values (%s,%s,'github',2025,40),(%s,%s,'stack_overflow',2025,7)",
                     (ws, pain, ws, pain))
        conn.execute("insert into research.pain_exemplars (workspace_id, pain_id, url, quote, source) values (%s,%s,'https://gh.test/i/1','Lag spikes','github')", (ws, pain))
        uc = conn.execute("""insert into research.use_cases (workspace_id, key, name, job, result, tier, includes)
                             values (%s,'fraud','Fraud features','Score payments','win','pitch_now','{scoring}') returning id""", (ws,)).fetchone()[0]
        tg = conn.execute("""insert into signals.tags (workspace_id, name, "group", origin_pain_id) values (%s,'Lag tag','pain',%s) returning id""", (ws, pain)).fetchone()[0]
        nt = conn.execute("""insert into signals.tags (workspace_id, name, "group") values (%s,'Backpressure','pain') returning id""", (ws,)).fetchone()[0]
        for i in range(4):
            s = conn.execute("insert into signals.signals (workspace_id, platform, title, link) values (%s,'reddit',%s,%s) returning id",
                             (ws, f"lag {i}", f"https://r.test/{tag}/{i}")).fetchone()[0]
            conn.execute("insert into signals.signal_tags (workspace_id, signal_id, tag_id) values (%s,%s,%s),(%s,%s,%s)", (ws, s, tg, ws, s, nt))
        person = conn.execute("""insert into crm.people (workspace_id, full_name, person_type, email, company_name, what_they_did)
                                 values (%s,'Dee','builder','dee@x.test','Hooli','Built a connector') returning id""", (ws,)).fetchone()[0]
        conn.execute("insert into crm.people (workspace_id, full_name, person_type) values (%s,'Att','attendee')", (ws,))
        ch = conn.execute("""insert into research.distribution_channels (workspace_id, family, name, competitors_listed, action)
                             values (%s,'directory','Stack Hub','{Kafka}','List here') returning id""", (ws,)).fetchone()[0]
        conn.execute("insert into research.distribution_channels (workspace_id, family, name) values (%s,'community','r/streaming')", (ws,))

    # problems & use cases: map items without a page are listed too, with counts and live signals
    r = client.get("/v1/market/problems", headers=H)
    assert r.status_code == 200, r.text
    items = {i["name"]: i for i in r.json()["items"]}
    lag = items["Consumer lag"]
    assert lag["topic_id"] is None and lag["id"] == str(pain) and lag["fit"] == "solved"
    assert lag["gh"] == 40 and lag["so"] == 7 and lag["signals_14d"] == 4 and lag["rising"] is True
    assert "Fraud features" not in items                      # one list: problems from signal patterns (untracked use cases drop out)
    assert lag["items"] == 1 and lag["items_by_source"] == {"github": 1} and lag["companies"] == 0

    assert client.post("/v1/market/problems/detect", headers=H).json() == {"new": 1, "refreshed": 0}
    cands = client.get("/v1/market/problems", headers=H).json()["candidates"]
    assert [c["name"] for c in cands] == ["Backpressure"]

    d = client.get(f"/v1/market/problems/{pain}", headers=H)
    assert d.status_code == 200, d.text
    d = d.json()
    assert d["pain"]["our_answer"] == "Keeps lag flat" and d["pain"]["exemplars"][0]["url"] == "https://gh.test/i/1"
    assert len(d["signals"]) == 4 and d["threads"] == [] and any(c["card"] == "blog" for c in d["channels"])

    t = client.post(f"/v1/market/problems/{pain}/track", headers=H).json()
    assert t["created"] is True
    assert client.post(f"/v1/market/problems/{pain}/track", headers=H).json() == {"topic_id": t["topic_id"], "created": False}
    d = client.get(f"/v1/market/problems/{pain}", headers=H).json()                   # the map id still resolves, now to the page
    assert d["topic_id"] == t["topic_id"] and d["stage"] == "draft"
    assert client.get(f"/v1/market/problems/{uc}", headers=H).status_code == 404

    a = client.post(f"/v1/market/candidates/{cands[0]['id']}/add", headers=H, json={}).json()
    assert a["created"] is True
    after = client.get("/v1/market/problems", headers=H).json()
    assert after["candidates"] == [] and any(i["topic_id"] == a["topic_id"] and i["signals_14d"] == 4 for i in after["items"])
    assert client.post(f"/v1/market/candidates/{uuid.uuid4()}/dismiss", headers=H).status_code == 404

    # people: only map people, never e-mails; contact state
    p = client.get("/v1/market/people", headers=H)
    assert p.status_code == 200 and "dee@x.test" not in p.text
    people = p.json()["people"]
    assert [x["full_name"] for x in people] == ["Dee"] and people[0]["has_email"] is True and people[0]["linkedin_search"]
    m = client.post(f"/v1/market/people/{person}/contacted", headers=H, json={"channel": "linkedin_note"}).json()
    assert m["contacted_at"] and m["contacted_by"] == "Owner"
    assert client.post(f"/v1/market/people/{person}/contacted", headers=H, json={"contacted": False}).json()["contacted_at"] is None

    # distribution: listing platforms first; status and the owner's listing URL
    dist = client.get("/v1/market/distribution", headers=H).json()
    assert [c["name"] for c in dist["channels"]] == ["Stack Hub", "r/streaming"]
    assert client.patch(f"/v1/market/distribution/{ch}", headers=H, json={"listed_url": "nope"}).status_code == 422
    up = client.patch(f"/v1/market/distribution/{ch}", headers=H, json={"status": "listed", "listed_url": "https://stackhub.test/us"}).json()
    assert up["status"] == "listed" and up["listed_url"] == "https://stackhub.test/us" and up["status_changed_at"]
    assert client.get("/v1/map", headers=H).status_code == 200
