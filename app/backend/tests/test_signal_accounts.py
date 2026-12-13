"""Companies found live from public signals (signal authors -> people + accounts), the Companies source filter,
and the per-channel content dashboard. Runs against the local Postgres; every HTTP call to GitHub, dev.to and
Stack Overflow is mocked with respx."""

import asyncio
import uuid
from datetime import date, timedelta

import httpx
import psycopg
import pytest
import respx
from fastapi.testclient import TestClient

from warmgraph import signal_accounts as sa
from warmgraph.api.main import app
from warmgraph.config import settings

INTERNAL = {"X-Internal-Secret": settings().internal_secret}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("delete from core.workspaces where slug ~ '^satest-'")
        conn.execute("delete from core.users where email like 'sa-%@test.dev'")


def owner_sql(sql, params=()):
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        cur = conn.execute(sql, params)
        return cur.fetchall() if cur.description else None


@pytest.fixture(scope="module")
def ws(client):
    tag = uuid.uuid4().hex[:6]
    tok = client.post("/v1/auth/session", json={"email": f"sa-{tag}@test.dev"}, headers=INTERNAL).json()["token"]
    wid = client.post("/v1/workspaces", json={"website_url": f"https://satest-{tag}.dev"}, headers={"Authorization": f"Bearer {tok}"}).json()["id"]
    return {"id": wid, "h": {"Authorization": f"Bearer {tok}", "X-Workspace-Id": wid}}


# ─────────────────────────────────────────────────────────── pure helpers

@pytest.mark.parametrize("raw,expected", [
    ("@acme-corp", "acme-corp"),
    ("Acme, Inc.", "Acme"),
    ("Globex Corporation", "Globex"),
    ("@northwind @other", "northwind"),
    ("https://www.initech.com/", "initech.com"),
    ("Freelance", None), ("self-employed", None), ("Student at MIT", None), ("University of Oslo", None),
    ("n/a", None), ("Apache", None), ("Apache Software Foundation", None), ("", None), (None, None),
])
def test_clean_company(raw, expected):
    assert sa.clean_company(raw) == expected


def test_parse_linkedin_author_and_handles():
    assert sa.parse_linkedin_author("Sage Pierce, Principal Software Engineer at Indeed") == {
        "name": "Sage Pierce", "title": "Principal Software Engineer", "company": "Indeed"}
    assert sa.parse_linkedin_author("Commenter (antifailure.dev)") == {}
    assert sa.parse_linkedin_author("Ana Lopez")["company"] is None
    assert sa.handle_of({"platform": "devto", "link": "https://dev.to/dave_k/my-post-1x", "author_name": "Dave K"}) == "dave_k"
    assert sa.handle_of({"platform": "x", "link": "https://x.com/someone/status/1", "author_name": "@someone"}) == "someone"
    assert sa.handle_of({"platform": "reddit", "link": "https://reddit.com/r/x/1", "author_name": "u/DueBid3298"}) == "DueBid3298"
    assert sa.handle_of({"platform": "github", "link": "https://github.com/a/b/issues/1", "author_name": "github-actions[bot]"}) is None


# ─────────────────────────────────────────────────────────── the backfill against the database

def _signal(w, platform, title, link, author, found_days_ago):
    return owner_sql("""insert into signals.signals (workspace_id, platform, title, link, author_name, found_at, posted_at)
                        values (%s,%s,%s,%s,%s,now() - %s * interval '1 day', now() - %s * interval '1 day') returning id""",
                     (w, platform, title, link, author, found_days_ago, found_days_ago))[0][0]


def _mock_profiles(router: respx.Router):
    gh = "https://api.github.com"
    router.get(f"{gh}/users/alice").mock(return_value=httpx.Response(200, json={
        "login": "alice", "name": "Alice Kim", "company": "@northwind", "blog": "alice.dev", "location": "Berlin",
        "twitter_username": "alicek", "html_url": "https://github.com/alice"}))
    router.get(f"{gh}/orgs/northwind").mock(return_value=httpx.Response(200, json={
        "login": "northwind", "name": "Northwind Traders", "blog": "https://northwind.example"}))
    router.get(f"{gh}/users/bob").mock(return_value=httpx.Response(200, json={"login": "bob", "name": "Bob", "company": "Confluent, Inc."}))
    router.get(f"{gh}/users/carol").mock(return_value=httpx.Response(200, json={"login": "carol", "name": None, "company": "Freelance"}))
    router.get(f"{gh}/users/dave-gh").mock(return_value=httpx.Response(200, json={"login": "dave-gh", "name": "Dave K", "company": "Initech"}))
    router.get(f"{gh}/users/zed").mock(return_value=httpx.Response(403, json={"message": "API rate limit exceeded"}))
    router.get("https://dev.to/api/users/by_username", params={"url": "dave_k"}).mock(return_value=httpx.Response(200, json={
        "username": "dave_k", "name": "Dave K", "github_username": "dave-gh", "twitter_username": None,
        "website_url": "https://dave.example", "location": "Austin"}))
    router.get("https://api.stackexchange.com/2.3/questions/4242").mock(return_value=httpx.Response(200, json={
        "items": [{"owner": {"user_id": 99, "display_name": "so&#39;user", "link": "https://stackoverflow.com/users/99/so-user"}}]}))
    router.get("https://api.stackexchange.com/2.3/users/99").mock(return_value=httpx.Response(200, json={
        "items": [{"display_name": "so&#39;user", "location": "Pune, India", "website_url": "", "link": "https://stackoverflow.com/users/99/so-user"}]}))


def _run(client, h, limit=50):
    r = client.post(f"/v1/accounts/link-signal-authors?limit={limit}", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def test_link_signal_authors_creates_people_and_companies(client, ws, monkeypatch):
    w, h = ws["id"], ws["h"]
    monkeypatch.setattr(sa, "DEVTO_PAUSE_S", 0)
    sa._CACHE.clear()
    owner_sql("insert into company.competitors (workspace_id, name, domain, \"group\") values (%s,'Apache Kafka / Confluent','confluent.io','direct')", (w,))
    initech = owner_sql("insert into crm.accounts (workspace_id, name, origin) values (%s,'Initech','manual') returning id", (w,))[0][0]
    s_alice = _signal(w, "github", "Consumer lag after rebalance", "https://github.com/o/r/issues/1", "alice", 1)
    s_bob = _signal(w, "github", "Broker restarts are slow", "https://github.com/o/r/issues/2", "bob", 2)
    s_carol = _signal(w, "github", "Memory spikes", "https://github.com/o/r/issues/3", "carol", 3)
    s_dave = _signal(w, "devto", "Outbox pattern in prod", "https://dev.to/dave_k/outbox-1x", "Dave K", 4)
    s_so = _signal(w, "stack_overflow", "How to replay a topic?", "https://stackoverflow.com/questions/4242/how-to", "so'user", 5)
    s_li = _signal(w, "linkedin", "We moved off Kafka", "https://www.linkedin.com/feed/update/urn:li:share:1/", "Eve Ng, Staff Engineer at Globex", 6)
    _signal(w, "github", "Bot issue", "https://github.com/o/r/issues/9", "github-actions[bot]", 7)
    s_zed = _signal(w, "github", "Partition skew", "https://github.com/o/r/issues/8", "zed", 8)

    with respx.mock(assert_all_called=False) as router:
        _mock_profiles(router)
        res = _run(client, h)
    assert res["checked"] == 7                    # the bot is never looked up
    assert res["rate_limited"] == ["github"]      # zed hit the limit and waits for the next run
    assert res["accounts_created"] == 2 and res["accounts_matched"] == 1

    acc = {r[0]: r for r in owner_sql("select name, origin::text, domain, id from crm.accounts where workspace_id = %s", (w,))}
    assert acc["Northwind Traders"][1] == "signal" and acc["Northwind Traders"][2] == "northwind.example"
    assert acc["Globex"][1] == "signal"
    assert not any("confluent" in n.lower() for n in acc)        # competitors never become accounts
    people = {r[0]: r for r in owner_sql("""select coalesce(github_login, full_name), account_id, company_name, lead_source, what_they_did,
                                             what_they_did_url, x_handle, site, location from crm.people where workspace_id = %s""", (w,))}
    a = people["alice"]
    assert a[1] == acc["Northwind Traders"][3] and a[3] == "signal" and a[4] == "Consumer lag after rebalance"
    assert a[5] == "https://github.com/o/r/issues/1" and a[6] == "alicek" and a[7] == "https://alice.dev" and a[8] == "Berlin"
    assert people["bob"][1] is None and people["bob"][2] == "Confluent"
    assert people["carol"][1] is None
    assert people["dave-gh"][1] == initech                         # dev.to -> GitHub -> existing account
    assert people["so'user"][7] == "https://stackoverflow.com/users/99/so-user" and people["so'user"][8] == "Pune, India"
    assert people["Eve Ng"][1] == acc["Globex"][3]

    sig = {r[0]: r for r in owner_sql("select id, person_id, account_id from signals.signals where workspace_id = %s", (w,))}
    assert sig[s_alice][2] == acc["Northwind Traders"][3] and sig[s_alice][1] is not None
    assert sig[s_bob][1] is not None and sig[s_bob][2] is None
    assert sig[s_carol][1] is not None and sig[s_dave][2] == initech and sig[s_so][1] is not None and sig[s_li][2] == acc["Globex"][3]
    assert sig[s_zed][1] is None
    acts = owner_sql("select count(*) from crm.activities where workspace_id = %s and type = 'signal'", (w,))[0][0]
    assert acts == 6

    # Running again does nothing new except retry zed (now found, no company); no duplicate people or activities.
    with respx.mock(assert_all_called=False) as router:
        _mock_profiles(router)
        router.get("https://api.github.com/users/zed").mock(return_value=httpx.Response(200, json={"login": "zed", "company": None}))
        again = _run(client, h)
    assert again["checked"] == 1 and again["people"] == 1 and again["accounts_created"] == 0
    assert owner_sql("select count(*) from crm.people where workspace_id = %s", (w,))[0][0] == 7
    assert owner_sql("select count(*) from crm.activities where workspace_id = %s and type = 'signal'", (w,))[0][0] == 7

    # The Companies list: source filter, the latest signal and the people behind it.
    rows = client.get("/v1/accounts?source=signal", headers=h).json()
    assert {r["name"] for r in rows} == {"Northwind Traders", "Globex"}
    nw = next(r for r in rows if r["name"] == "Northwind Traders")
    assert nw["latest_signal"]["link"] == "https://github.com/o/r/issues/1" and nw["latest_signal"]["platform"] == "github"
    assert nw["people_top"][0]["github_login"] == "alice" and nw["people_top"][0]["what_they_did_url"] == "https://github.com/o/r/issues/1"
    assert {r["name"] for r in client.get("/v1/accounts?source=manual", headers=h).json()} == {"Initech"}
    counts = client.get("/v1/accounts/sources", headers=h).json()
    assert counts["signal"] == 2 and counts["manual"] == 1 and counts["all"] == 3
    detail = client.get(f"/v1/accounts/{acc['Northwind Traders'][3]}", headers=h).json()
    assert detail["signals"][0]["person_name"] == "Alice Kim" and detail["signals"][0]["person_github"] == "alice"
    alice = next(p for p in detail["people"] if p["github_login"] == "alice")
    assert alice["signals"][0]["link"] == "https://github.com/o/r/issues/1"
    assert any(t["type"] == "signal" for t in detail["timeline"])


def test_after_save_never_raises(monkeypatch):
    def broken(*a, **k):
        raise RuntimeError("database down")
    monkeypatch.setattr(sa, "tenant", broken)
    asyncio.run(sa.after_save("00000000-0000-0000-0000-000000000000", [{"id": "x"}]))


# ─────────────────────────────────────────────────────────── per-channel dashboard and "needs you"

def test_channel_dashboard_and_needs_you(client, ws):
    w, h = ws["id"], ws["h"]
    assert client.get("/v1/hub/platforms/myspace/dashboard", headers=h).status_code == 404
    post = client.post("/v1/posts", headers=h, json={"title": "Replay demo repo", "platform": "github", "asset_type": "code", "body": "Code"}).json()
    review = client.post("/v1/posts", headers=h, json={"title": "Launch thread", "platform": "hacker_news", "body": "Hi"}).json()
    client.patch(f"/v1/posts/{review['id']}", headers=h, json={"status": "in_review"})
    today = date.today()
    owner_sql("""insert into analytics.post_metrics_daily (workspace_id, post_id, date, impressions, views, stars, forks)
                 values (%s,%s,%s,0,40,5,1), (%s,%s,%s,0,60,7,2)""",
              (w, post["id"], today - timedelta(days=2), w, post["id"], today))
    d = client.get("/v1/hub/platforms/github/dashboard", headers=h).json()
    assert d["card"]["card"] == "github" and d["card"]["posts"] == 1
    assert d["card"]["stars"] == 7 and d["card"]["views"] == 60          # latest day per post
    assert len(d["series"]) == 30 and d["series"][-1]["stars"] == 7 and d["series"][-3]["views"] == 40
    assert [p["id"] for p in d["posts"]] == [post["id"]]
    assert client.get("/v1/hub/platforms/blog/dashboard?days=7", headers=h).json()["series"].__len__() == 7
    n = client.get("/v1/hub/needs-you", headers=h).json()
    assert review["id"] in [p["id"] for p in n["in_review"]]
    assert isinstance(n["threads"], list) and isinstance(n["waiting"], list)
