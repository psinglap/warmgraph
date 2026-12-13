"""Brand context: colour validation, CSS sampling, CRUD with a dated change log, prompt text, profile edits."""

import uuid

import psycopg
import pytest
from fastapi.testclient import TestClient

from warmgraph.api.main import app
from warmgraph.brand import clean_draft, css_fonts, css_palette, norm_hex
from warmgraph.config import settings
from warmgraph.connectors.notion_import import group_of, guess_mapping, level_of, platform_of, post_status_of

INTERNAL = {"X-Internal-Secret": settings().internal_secret}


def test_norm_hex():
    assert norm_hex("#ABC") == "#aabbcc" and norm_hex("1a2B3c") == "#1a2b3c"
    for bad in ("", "#12345", "red", "#ggg", None):
        with pytest.raises(ValueError):
            norm_hex(bad)


def test_css_sampling():
    css = ":root{--brand:#5B21B6;--muted:#888888} a{color:#5b21b6} .b{background:#5B21B6;color:#f97316} p{color:#888}" \
          "h1{font-family:'Space Grotesk', system-ui, sans-serif} body{font-family: Inter, -apple-system, Arial}"
    pal = css_palette(css)
    assert pal[0]["hex"] == "#5b21b6" and pal[0]["var"] == "brand" and pal[0]["count"] == 3
    assert pal[-1]["hex"] == "#888888"                                   # greys go last
    assert css_fonts(css, '<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400">') == \
        ["Space Grotesk", "Inter", "IBM Plex Mono"]


def test_clean_draft_drops_bad_colours():
    d = clean_draft({"colors": [{"role": "primary", "name": "Ink", "light": "#000", "dark": "fff"},
                                {"role": "accent", "name": "Bad", "light": "blue", "dark": "#00f"}],
                     "names": [{"say": " ", "dont": ""}, {"say": "Prod", "dont": "prod"}], "fonts": []})
    assert d["colors"] == [{"role": "primary", "name": "Ink", "light": "#000000", "dark": "#ffffff"}]
    assert [n["say"] for n in d["names"]] == ["Prod"]


def test_notion_values_read_by_meaning():
    assert level_of("🔴 High") == "high" and level_of(None) == "medium"
    assert group_of("🔁 Switching") == "switching" and group_of("⚡ Use cases") == "use_case" and group_of("🟢 Us") == "us"
    assert group_of("User stories") == "pain"
    assert platform_of("Hacker News") == "hacker_news" and platform_of("X") == "x" and platform_of("Company website") == "web"
    assert post_status_of("Ready to go live") == "ready" and post_status_of("Changes needed") == "changes_needed"
    m = guess_mapping("signals", [{"name": "Headline", "type": "title"}, {"name": "Link", "type": "url"}, {"name": "Platform", "type": "select"}])
    assert m == {"title": "Headline", "link": "Link", "platform": "Platform"}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("delete from core.workspaces where slug ~ '^brnd-'")
        conn.execute("delete from core.users where email like '%@brandtest.dev'")


def H(token, ws):
    return {"Authorization": f"Bearer {token}", "X-Workspace-Id": ws}


def test_brand_crud_changes_and_context(client):
    tag = uuid.uuid4().hex[:6]
    t = client.post("/v1/auth/session", json={"email": f"o-{tag}@brandtest.dev"}, headers=INTERNAL).json()["token"]
    ws = client.post("/v1/workspaces", json={"website_url": f"https://brnd-{tag}.dev"}, headers={"Authorization": f"Bearer {t}"}).json()["id"]
    h = H(t, ws)

    b = client.get("/v1/brand", headers=h).json()
    assert b["names"] == [] and b["colors"] == [] and b["changes"] == []

    # profile: editable, no approval step
    r = client.put("/v1/profile", headers=h, json={"product_name": "Quill", "open_source_relation": "Built on the open-source Ink project",
                                                   "product_type": "dev_infra", "strong_today": ["Fast writes"], "missing": ["Multi-region"],
                                                   "voice": "Plain and exact", "own_repos": ["https://github.com/q/q"],
                                                   "standard_lines": [{"topic": "Hosting", "text": "Runs in your cloud account."}]})
    assert r.status_code == 200, r.text
    p = client.get("/v1/profile", headers=h).json()
    assert p["product_name"] == "Quill" and p["missing"] == ["Multi-region"] and p["standard_lines"][0]["topic"] == "Hosting"
    assert client.put("/v1/profile", headers=h, json={"product_type": "spaceship"}).status_code == 422

    client.patch("/v1/brand", headers=h, json={"narrative": "Teams lose data.\nQuill keeps it.", "voice": "Plain",
                                                "voice_good": "Quill writes in 2 ms.", "voice_bad": "Blazing-fast revolutionary!"})
    assert client.patch("/v1/brand", headers=h, json={"voice": "Plain"}).json()["changed"] == []    # no-op logs nothing
    n = client.post("/v1/brand/terms", headers=h, json={"kind": "name", "term": "Quill Cloud", "note": "\"QuillCloud\" or \"quill cloud\""}).json()
    client.post("/v1/brand/terms", headers=h, json={"kind": "avoid", "term": "blazing-fast", "note": "hype"})
    assert client.post("/v1/brand/colors", headers=h, json={"role": "primary", "name": "Ink", "light": "zzz", "dark": "#000"}).status_code == 422
    col = client.post("/v1/brand/colors", headers=h, json={"role": "primary", "name": "Ink", "light": "#1B1B1B", "dark": "#FFF"}).json()
    client.put(f"/v1/brand/colors/{col['id']}", headers=h, json={"role": "primary", "name": "Ink", "light": "#111111", "dark": "#fafafa"})
    assert client.post("/v1/brand/assets", headers=h, json={"kind": "logo_light", "name": "Wordmark"}).status_code == 422
    client.post("/v1/brand/assets", headers=h, json={"kind": "logo_light", "name": "Wordmark", "url": "https://cdn.example/logo.svg", "value": "White pages"})
    client.post("/v1/brand/assets", headers=h, json={"kind": "font", "name": "Inter", "value": "body"})
    client.delete(f"/v1/brand/terms/{n['id']}", headers=h)

    b = client.get("/v1/brand", headers=h).json()
    assert b["colors"][0]["light"] == "#111111" and b["colors"][0]["dark"] == "#fafafa"
    assert [lg["name"] for lg in b["logos"]] == ["Wordmark"] and [f["name"] for f in b["fonts"]] == ["Inter"]
    texts = [c["change_text"] for c in b["changes"]]
    assert any(x.startswith("Product name") for x in texts)
    assert any("narrative" in x.lower() for x in texts) and any(x.startswith("Colour changed: Ink") for x in texts)
    assert any(x == "Name removed: Quill Cloud" for x in texts) and all(c["at"] for c in b["changes"])

    ctx = client.get("/v1/brand/context", headers=h).json()["text"]
    assert 'Say "Quill", not "we", in titles' in ctx
    assert '"blazing-fast"' in ctx and "Never name a competitor" in ctx and "No hype" in ctx
    assert "Teams lose data." in ctx and "Bad: Blazing-fast revolutionary!" in ctx
    assert "Quill Cloud" not in ctx                                                     # removed names are gone
