"""Live run against the local Postgres with the network and models mocked: run order, one agent failing never
stops the others, AI agents skip without a model, and the shape of GET /v1/run/latest."""

import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from warmgraph import live_run, research
from warmgraph.api.main import app
from warmgraph.config import settings
from warmgraph.db import tenant

INTERNAL = {"X-Internal-Secret": settings().internal_secret}
CONFIGURED = {"configured": True, "provider": "groq", "model": "gpt-oss-120b", "label": "Open model · gpt-oss-120b via Groq"}
NONE = {"configured": False, "provider": None, "model": None, "label": None}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("delete from core.workspaces where slug ~ '^liverun-'")
        conn.execute("delete from core.users where email like 'liverun-%@test.dev'")


def owner_sql(sql, params=()):
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        cur = conn.execute(sql, params)
        return cur.fetchall() if cur.description else None


@pytest.fixture()
def ws(client):
    tag = uuid.uuid4().hex[:6]
    tok = client.post("/v1/auth/session", json={"email": f"liverun-{tag}@test.dev"}, headers=INTERNAL).json()["token"]
    wid = client.post("/v1/workspaces", json={"website_url": f"https://liverun-{tag}.dev"}, headers={"Authorization": f"Bearer {tok}"}).json()["id"]
    return {"id": wid, "h": {"Authorization": f"Bearer {tok}", "X-Workspace-Id": wid}}


def fake_steps(monkeypatch, calls, fail=()):
    def make(key):
        async def step(w, ctx):
            calls.append(key)
            if key in fail:
                raise RuntimeError(f"{key} broke")
            return {"counts": {"n": 1}, "note": f"{key} ok"}
        return step
    for k in live_run.LIVE_KEYS:
        monkeypatch.setitem(live_run.STEPS, k, make(k))


def test_latest_before_any_run(client, ws, monkeypatch):
    monkeypatch.setattr(live_run, "model_status", lambda conn, w: _const(NONE))
    r = client.get("/v1/run/latest", headers=ws["h"])
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["run"] is None and body["model"]["configured"] is False
    assert body["website_url"].startswith("https://liverun-")
    assert [a["key"] for a in body["agents"]] == [a["key"] for a in live_run.AGENTS]
    assert all(a["status"] == "waiting" and a["items"] == [] for a in body["agents"])


async def _const(v):
    return v


def test_run_order_failure_isolation_and_payload(client, ws, monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(live_run, "model_status", lambda conn, w: _const(CONFIGURED))

    async def fake_phase(w, run_id, phase, n_accounts=40):
        calls.append(phase)
        async with tenant(w) as conn:
            await conn.execute("""insert into research.map_phase_runs (workspace_id, run_id, phase_no, phase_key, status, started_at, finished_at, counts, error)
                                  values (%s,%s,%s,%s,%s,now(),now(),%s,%s)""",
                               (w, run_id, research.PHASES[phase]["no"], phase, "failed" if phase == "benchmarks" else "done",
                                '{"saved": 2}', "boom" if phase == "benchmarks" else None))
            if phase == "pains":
                await conn.execute("insert into research.pains (workspace_id, key, name, fit) values (%s,'lag','Consumer lag spikes','solved')", (w,))
                await conn.execute("""insert into research.pain_exemplars (workspace_id, pain_id, url) select %s, id, 'https://x.test/1'
                                      from research.pains where key = 'lag'""", (w,))
        if phase == "benchmarks":
            raise RuntimeError("boom")

    monkeypatch.setattr(research, "run_phase", fake_phase)
    fake_steps(monkeypatch, calls, fail=("signals",))

    r = client.post("/v1/run", headers=ws["h"], json={"url": "liverun-new.dev"})   # background task finishes before return
    assert r.status_code == 200, r.text
    assert r.json()["started"] is True
    assert calls == research.BEFORE_SIGNALS + ["signals"] + research.AFTER_SIGNALS + ["content"]
    assert [a["key"] for a in live_run.AGENTS] == calls

    body = client.get("/v1/run/latest", headers=ws["h"]).json()
    assert body["run"]["status"] == "done" and body["run"]["url"] == "https://liverun-new.dev"
    assert body["website_url"] == "https://liverun-new.dev"
    assert owner_sql("select status::text from research.map_runs where workspace_id = %s", (ws["id"],))[0][0] == "failed"
    st = {a["key"]: a for a in body["agents"]}
    assert st["benchmarks"]["status"] == "failed" and st["benchmarks"]["error"] == "boom"
    assert st["signals"]["status"] == "failed" and "signals broke" in st["signals"]["error"]
    for k in ("product", "distribution", "pains", "people", "accounts", "content"):     # the rest still ran
        assert st[k]["status"] == "done", k
    assert st["pains"]["counts"]["saved"] == 2
    assert st["pains"]["items"][0] == {**st["pains"]["items"][0], "kind": "Problem", "title": "Consumer lag spikes",
                                       "meta": "1 issues · solved"}
    assert st["pains"]["items"][0]["href"] == f"/problems/{st['pains']['items'][0]['id']}"
    assert "use_cases" not in st and "topics" not in st and "threads" not in st
    assert owner_sql("select count(*) from content.topics where workspace_id = %s", (ws["id"],))[0][0] == 1   # page opened after problems
    assert st["product"]["page"] == "profile" and st["pains"]["page"] == "problems"
    for a in body["agents"]:
        assert set(a) >= {"key", "label", "status", "elapsed_s", "counts", "note", "error", "items", "started_at", "finished_at"}
        assert a["elapsed_s"] is not None and a["elapsed_s"] >= 0

    again = client.post("/v1/run", headers=ws["h"], json={})                        # previous one is done: a new run starts
    assert again.json()["started"] is True and again.json()["run_id"] != r.json()["run_id"]


def test_no_model_skips_ai_agents(client, ws, monkeypatch):
    calls: list[str] = []
    monkeypatch.setattr(live_run, "model_status", lambda conn, w: _const(NONE))

    async def no_map(*a, **k):
        raise AssertionError("map must not run without a model")

    monkeypatch.setattr(research, "run_phase", no_map)
    fake_steps(monkeypatch, calls)
    r = client.post("/v1/run", headers=ws["h"], json={})
    assert r.status_code == 200, r.text
    assert calls == ["signals"]                                                      # rule-based / public-API parts still run
    body = client.get("/v1/run/latest", headers=ws["h"]).json()
    assert body["run"]["no_model"] is True and body["run"]["map_run_id"] is None
    st = {a["key"]: a for a in body["agents"]}
    for k in ("product", "competitors", "pains", "accounts", "distribution", "content"):
        assert st[k]["status"] == "skipped" and "no model" in st[k]["note"].lower(), k
    assert st["signals"]["status"] == "done"
    pages = client.get("/v1/run/menu", headers=ws["h"]).json()["pages"]          # just finished: menu shows each page's state
    assert pages["signals"] == {"status": "done", "n": None}
    assert pages["profile"]["status"] == "skipped" and pages["profile"]["n"] is None


def test_bad_url_and_menu(client, ws):
    assert client.post("/v1/run", headers=ws["h"], json={"url": "not a site"}).status_code == 400
    m = client.get("/v1/run/menu", headers=ws["h"])
    assert m.status_code == 200, m.text
    assert set(m.json()) == {"signals_new", "in_review", "run_active", "pages"}


def test_one_run_at_a_time(client, ws, monkeypatch):
    owner_sql("insert into ops.live_runs (workspace_id, status) values (%s, 'running')", (ws["id"],))
    called = []
    monkeypatch.setattr(live_run, "run_live", lambda *a: called.append(a))
    r = client.post("/v1/run", headers=ws["h"], json={})
    assert r.json()["started"] is False and called == []
