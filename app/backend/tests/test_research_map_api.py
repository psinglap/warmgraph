"""Map endpoint and the claims register (G5) through the API, against the local Postgres."""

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
        conn.execute("delete from core.workspaces where slug ~ '^mapclaims-'")
        conn.execute("delete from core.users where email like 'map-%@test.dev'")


def test_map_endpoint_and_claims_register(client):
    tag = uuid.uuid4().hex[:6]
    tok = client.post("/v1/auth/session", json={"email": f"map-{tag}@test.dev", "name": "Owner"}, headers=INTERNAL).json()["token"]
    ws = client.post("/v1/workspaces", json={"website_url": f"https://mapclaims-{tag}.com"}, headers={"Authorization": f"Bearer {tok}"}).json()["id"]
    H = {"Authorization": f"Bearer {tok}", "X-Workspace-Id": ws}
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("""insert into crm.people (workspace_id, full_name, person_type, email, company_name) values (%s,'Dee','voice','dee@x.test','Hooli')""", (ws,))

    c = client.post("/v1/map/claims", headers=H, json={"text": "3× faster", "number": "3×", "source_url": "https://a.test/b", "label": "VENDOR"})
    assert c.status_code == 200, c.text
    cid = c.json()["id"]
    assert c.json()["approved"] is False and c.json()["label"] == "VENDOR"
    a = client.patch(f"/v1/map/claims/{cid}", headers=H, json={"approved": True}).json()
    assert a["approved"] is True and a["approved_at"] and a["approved_by"] == "Owner"
    e = client.patch(f"/v1/map/claims/{cid}", headers=H, json={"text": "2× faster"}).json()
    assert e["text"] == "2× faster" and e["approved"] is False and e["approved_at"] is None   # edits go back for approval
    assert client.patch(f"/v1/map/claims/{cid}", headers=H, json={"source_url": "nope"}).status_code == 400

    m = client.get("/v1/map", headers=H)
    assert m.status_code == 200, m.text
    body = m.json()
    for k in ("profile", "claims", "anchors", "adoption", "benchmarks", "tiles", "attributes", "heat", "pains", "use_cases", "people", "accounts", "channels", "headlines"):
        assert k in body
    assert body["claims"][0]["text"] == "2× faster"
    dee = next(p for p in body["people"] if p["full_name"] == "Dee")
    assert "email" not in dee and dee["linkedin_search"].startswith("https://www.linkedin.com/search/")
    assert "dee@x.test" not in m.text

    assert client.delete(f"/v1/map/claims/{cid}", headers=H).json() == {"deleted": True}
    assert client.get("/v1/map", headers=H).json()["claims"] == []
