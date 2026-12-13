"""API flow tests against the local Postgres (database `warmgraph`, migrations applied).

Each test run creates its own throwaway users and workspaces, so it never touches seeded data.
"""

import uuid

import pytest
from fastapi.testclient import TestClient

from warmgraph.api.main import app
from warmgraph.config import settings

INTERNAL = {"X-Internal-Secret": settings().internal_secret}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    import psycopg
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:   # leave no test data behind
        conn.execute("delete from core.workspaces where slug ~ '^(alpha|beta|kappa)-'")
        conn.execute("delete from core.users where email like '%@test.dev'")


def login(client, email):
    r = client.post("/v1/auth/session", json={"email": email}, headers=INTERNAL)
    assert r.status_code == 200, r.text
    return r.json()["token"]


def new_workspace(client, token, site):
    r = client.post("/v1/workspaces", json={"website_url": site}, headers={"Authorization": f"Bearer {token}"})
    assert r.status_code == 200, r.text
    return r.json()["id"]


def H(token, ws):
    return {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws}


def test_session_requires_internal_secret(client):
    assert client.post("/v1/auth/session", json={"email": "a@b.c"}).status_code == 403


def test_full_flow_and_isolation(client):
    tag = uuid.uuid4().hex[:6]
    ta, tb = login(client, f"a-{tag}@test.dev"), login(client, f"b-{tag}@test.dev")
    wa, wb = new_workspace(client, ta, f"https://alpha-{tag}.com"), new_workspace(client, tb, f"https://beta-{tag}.io")

    # defaults are seeded
    s = client.get("/v1/settings", headers=H(ta, wa)).json()
    assert {x["job"] for x in s["schedules"]} >= {"signals_daily", "stats_daily", "posting"}
    assert any(r["section"] == "replies" for r in client.get("/v1/playbook", headers=H(ta, wa)).json())

    # tags
    r = client.post("/v1/tags", headers=H(ta, wa), json={"name": "Lag", "group": "pain", "phrases": ["consumer lag", " burrow "], "platforms": ["reddit"]})
    assert r.status_code == 200 and sorted(r.json()["phrases"]) == ["burrow", "consumer lag"]

    # onboarding adds the "us" + switching tags and marks onboarded
    r = client.post("/v1/onboarding/complete", headers=H(ta, wa), json={"one_liner": "x", "competitors": ["Acme"], "build_map": False})
    assert r.status_code == 200
    names = {t["name"] for t in client.get("/v1/tags", headers=H(ta, wa)).json()}
    assert {"Lag", "Mention", "Switching"} <= names

    # posts + gate + review
    asset = client.post("/v1/assets", headers=H(ta, wa), json={"kind": "blog", "title": "Launch blog", "url": "https://alpha.com/b"}).json()
    post = client.post("/v1/posts", headers=H(ta, wa), json={"title": "Launch", "platform": "linkedin", "body": "hi", "gate_asset_id": asset["id"]}).json()
    assert post["gate"].startswith("⛔") and post["is_clear"] is False
    client.patch(f"/v1/assets/{asset['id']}", headers=H(ta, wa), json={"kind": "blog", "title": "Launch blog", "url": "https://alpha.com/b", "is_live": True})
    post = client.post(f"/v1/posts/{post['id']}/review", headers=H(ta, wa), json={"decision": "approve"}).json()
    assert post["status"] == "ready" and post["is_clear"] is True

    # accounts + timeline
    acc = client.post("/v1/accounts", headers=H(ta, wa), json={"name": "Globex", "domain": "globex.com"}).json()
    client.patch(f"/v1/accounts/{acc['id']}", headers=H(ta, wa), json={"stage": "reached", "note": "Met at conf"})
    detail = client.get(f"/v1/accounts/{acc['id']}", headers=H(ta, wa)).json()
    assert detail["stage"] == "reached" and {t["type"] for t in detail["timeline"]} == {"stage_change", "note"}

    # isolation: B can't see or touch A's data, and can't use A's workspace id
    assert client.get("/v1/tags", headers=H(tb, wb)).json() == [t for t in client.get("/v1/tags", headers=H(tb, wb)).json() if t["name"] != "Lag"]
    assert client.get(f"/v1/accounts/{acc['id']}", headers=H(tb, wb)).status_code == 404
    assert client.get("/v1/tags", headers=H(tb, wa)).status_code == 403

    # AI endpoints without a model key answer with a clear 409, never a crash
    r = client.post(f"/v1/accounts/{acc['id']}/brief", headers=H(ta, wa))
    assert r.status_code in (200, 409)


def test_api_key_scopes_and_mcp_approval(client):
    tag = uuid.uuid4().hex[:6]
    t = login(client, f"k-{tag}@test.dev")
    ws = new_workspace(client, t, f"https://kappa-{tag}.dev")
    key = client.post("/v1/api-keys", headers=H(t, ws), json={"name": "claude", "scopes": ["read", "draft"]}).json()["key"]
    K = {"Authorization": f"Bearer {key}"}
    assert client.get("/v1/today", headers=K).status_code == 200
    # a draft-scoped key asking to schedule goes to review instead
    post = client.post("/v1/posts", headers=K, json={"title": "From Claude", "platform": "x", "body": "hello"}).json()
    assert post["created_via"] == "mcp"
    r = client.patch(f"/v1/posts/{post['id']}", headers=K, json={"status": "scheduled"})
    assert r.status_code == 200 and r.json()["status"] == "in_review"
    # with auto-approve on, it schedules
    client.put("/v1/settings/approvals", headers=H(t, ws), json={"action": "schedule_post", "auto_approve": True})
    assert client.patch(f"/v1/posts/{post['id']}", headers=K, json={"status": "scheduled"}).json()["status"] == "scheduled"
    # revoked keys stop working
    kid = client.get("/v1/api-keys", headers=H(t, ws)).json()[0]["id"]
    client.delete(f"/v1/api-keys/{kid}", headers=H(t, ws))
    assert client.get("/v1/today", headers=K).status_code == 401
