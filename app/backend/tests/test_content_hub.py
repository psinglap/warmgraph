"""Content hub against the local Postgres: topic sync, link propagation, thread dedupe and competitor-owned
threads, the go-live gate, approval enforcement for API keys, playbook seeds and the live-signal copy job.
No network: nothing here searches or checks links."""

import uuid
from datetime import date, datetime, timedelta, timezone

import psycopg
import pytest
from fastapi.testclient import TestClient

from warmgraph.api.main import app
from warmgraph.config import settings
from warmgraph.content import threads as th

INTERNAL = {"X-Internal-Secret": settings().internal_secret}


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        conn.execute("delete from core.workspaces where slug ~ '^hubtest-'")
        conn.execute("delete from core.users where email like 'hub-%@test.dev'")


def owner_sql(sql, params=()):
    with psycopg.connect(settings().owner_database_url, autocommit=True) as conn:
        cur = conn.execute(sql, params)
        return cur.fetchall() if cur.description else None


@pytest.fixture(scope="module")
def ws(client):
    tag = uuid.uuid4().hex[:6]
    tok = client.post("/v1/auth/session", json={"email": f"hub-{tag}@test.dev"}, headers=INTERNAL).json()["token"]
    wid = client.post("/v1/workspaces", json={"website_url": f"https://hubtest-{tag}.dev"}, headers={"Authorization": f"Bearer {tok}"}).json()["id"]
    return {"id": wid, "h": {"Authorization": f"Bearer {tok}", "X-Workspace-Id": wid}}


def test_topic_sync_creates_missing_and_keeps_edits(client, ws):
    w, h = ws["id"], ws["h"]
    owner_sql("""insert into research.pains (workspace_id, key, name, fit) values
                 (%s,'p1','Consumers run out of memory','solved'), (%s,'p2','Slow restarts','partly'), (%s,'p3','Not us','not_fit')""", (w, w, w))
    owner_sql("""insert into research.use_cases (workspace_id, key, name, result, tier) values
                 (%s,'u1','Fleet telemetry','win','pitch_now'), (%s,'u2','Later thing','lose','after_roadmap')""", (w, w))
    r = client.post("/v1/hub/topics/sync", headers=h).json()
    assert r == {"created": 3, "problems": 2, "use_cases": 1}
    topics = client.get("/v1/hub/topics", headers=h).json()
    assert {t["title"] for t in topics} == {"Consumers run out of memory", "Slow restarts", "Fleet telemetry"}
    t = next(t for t in topics if t["title"] == "Slow restarts")
    assert t["fit"] == "partly" and t["stage"] == "draft"
    client.patch(f"/v1/hub/topics/{t['id']}", headers=h, json={"title": "Restarts take too long", "stage": "ready_for_content"})
    assert client.post("/v1/hub/topics/sync", headers=h).json()["created"] == 0
    again = {x["id"]: x for x in client.get("/v1/hub/topics", headers=h).json()}
    assert again[t["id"]]["title"] == "Restarts take too long" and again[t["id"]]["stage"] == "ready_for_content"


def test_links_propagate_to_posts_and_threads_and_gate_holds(client, ws):
    h = ws["h"]
    topic = client.post("/v1/hub/topics", headers=h, json={"kind": "problem", "title": "Lag spikes"}).json()
    client.patch(f"/v1/hub/topics/{topic['id']}", headers=h, json={"blog_url": "https://hubtest.dev/preview/lag"})
    post = client.post("/v1/posts", headers=h, json={"title": "Lag post", "platform": "hacker_news", "topic_id": topic["id"], "links_to": "blog",
                                                     "body": "We measured it: https://hubtest.dev/preview/lag"}).json()
    assert post["post_link"] == "https://hubtest.dev/preview/lag"
    assert post["post_now_url"].startswith("https://news.ycombinator.com/submitlink?u=https%3A%2F%2Fhubtest.dev%2Fpreview%2Flag")
    assert post["is_clear"] is False and "blog" in post["gate"]
    # a typed post_link can't override the topic's link
    p2 = client.patch(f"/v1/posts/{post['id']}", headers=h, json={"post_link": "https://other.dev"}).json()
    assert p2["post_link"] == "https://hubtest.dev/preview/lag"
    # the gate holds scheduling until the blog is live
    r = client.patch(f"/v1/posts/{post['id']}", headers=h, json={"status": "scheduled", "publish_at": "2030-01-01T09:00:00Z"})
    assert r.status_code == 409 and "blog" in r.json()["detail"]
    assert client.get(f"/v1/posts/{post['id']}", headers=h).json()["status"] == "draft"

    thread = client.post("/v1/hub/threads", headers=h, json={"url": "https://github.com/someone/proj/issues/7", "title": "Lag after deploy",
                                                         "topic_ids": [topic["id"]]}).json()
    assert thread["status"] == "waiting_for_blog"
    r = client.put(f"/v1/hub/threads/{thread['id']}/draft", headers=h, json={"body": "Does the lag start right after a rebalance?\nWe measured this case here, if it helps: {BLOG}"})
    assert r.status_code == 200 and r.json()["open_markers"] == ["{BLOG}"]
    # approving while the blog isn't live is refused
    assert client.patch(f"/v1/hub/threads/{thread['id']}", headers=h, json={"status": "approved"}).status_code == 409

    # the blog moves to its final URL and goes live: post link, post text and thread draft follow
    r = client.patch(f"/v1/hub/topics/{topic['id']}", headers=h, json={"blog_url": "https://hubtest.dev/blog/lag", "blog_live": True}).json()
    assert r["changed"]["posts"] == 1 and r["changed"]["released_threads"] == 1
    assert r["topic"]["stage"] == "live"
    p = client.get(f"/v1/posts/{post['id']}", headers=h).json()
    assert p["post_link"] == "https://hubtest.dev/blog/lag" and "https://hubtest.dev/blog/lag" in p["body"] and "preview" not in p["body"]
    assert p["is_clear"] is True
    t = client.get(f"/v1/hub/threads?topic_id={topic['id']}", headers=h).json()[0]
    assert t["status"] == "to_review" and t["draft_comment"].endswith("https://hubtest.dev/blog/lag") and t["open_markers"] == []
    assert client.patch(f"/v1/hub/threads/{t['id']}", headers=h, json={"status": "approved"}).json()["status"] == "approved"
    assert client.patch(f"/v1/hub/threads/{t['id']}", headers=h, json={"status": "posted"}).status_code == 400   # needs the comment link
    done = client.patch(f"/v1/hub/threads/{t['id']}", headers=h, json={"status": "posted", "comment_url": "https://github.com/someone/proj/issues/7#c1"}).json()
    assert done["status"] == "posted"
    ok = client.patch(f"/v1/posts/{post['id']}", headers=h, json={"status": "scheduled", "publish_at": "2030-01-01T09:00:00Z"})
    assert ok.status_code == 200 and ok.json()["status"] == "scheduled" and ok.json()["approved_at"]

    detail = client.get(f"/v1/hub/topics/{topic['id']}", headers=h).json()
    assert len(detail["thread_list"]) == 1 and len(detail["post_list"]) == 1 and detail["channels"] == ["hacker_news"]


def test_one_row_per_thread_and_competitor_owned(client, ws):
    w, h = ws["id"], ws["h"]
    a = client.post("/v1/hub/topics", headers=h, json={"kind": "problem", "title": "Topic A"}).json()
    b = client.post("/v1/hub/topics", headers=h, json={"kind": "use_case", "title": "Topic B"}).json()
    url = "https://github.com/someone/dup/issues/1"
    t1 = client.post("/v1/hub/threads", headers=h, json={"url": url, "topic_ids": [a["id"]]}).json()
    t2 = client.post("/v1/hub/threads", headers=h, json={"url": url + "/", "topic_ids": [b["id"]]}).json()
    assert t1["id"] == t2["id"] and {x["title"] for x in t2["topics"]} == {"Topic A", "Topic B"}
    assert owner_sql("select count(*) from content.threads where workspace_id = %s and url like %s", (w, url + "%"))[0][0] == 1

    owner_sql("insert into company.competitors (workspace_id, name, domain, \"group\") values (%s,'Rivalco','rivalco.io','direct')", (w,))
    comp = client.post("/v1/hub/threads", headers=h, json={"url": "https://github.com/rivalco/rivalco-client/issues/42", "topic_ids": [a["id"]]}).json()
    assert comp["competitor_owned"] is True
    r = client.put(f"/v1/hub/threads/{comp['id']}/draft", headers=h, json={"body": "Try a smaller batch.\nMeasured here: {BLOG}"})
    assert r.status_code == 422
    assert client.put(f"/v1/hub/threads/{comp['id']}/draft", headers=h, json={"body": "Try a smaller batch and watch the heap."}).status_code == 200
    assert client.put(f"/v1/hub/threads/{t1['id']}/draft", headers=h, json={"body": "See https://typed.dev"}).status_code == 422


def test_api_keys_need_policies_to_schedule_or_publish(client, ws):
    h = ws["h"]
    key = client.post("/v1/api-keys", headers=h, json={"name": "mcp", "scopes": ["read", "draft", "publish"]}).json()["key"]
    k = {"Authorization": f"Bearer {key}"}
    p = client.post("/v1/posts", headers=k, json={"title": "From Claude", "platform": "linkedin", "body": "hi", "status": "published"}).json()
    assert p["status"] == "in_review" and p["approved_at"] is None
    assert client.patch(f"/v1/posts/{p['id']}", headers=k, json={"status": "published", "live_url": "https://x"}).json()["status"] == "in_review"
    assert client.patch(f"/v1/posts/{p['id']}", headers=k, json={"status": "scheduled", "publish_at": "2030-01-01T09:00:00Z"}).json()["status"] == "in_review"
    assert client.post(f"/v1/posts/{p['id']}/review", headers=k, json={"decision": "approve"}).json()["status"] == "in_review"

    client.put("/v1/settings/approvals", headers=h, json={"action": "schedule_post", "auto_approve": True})
    s = client.patch(f"/v1/posts/{p['id']}", headers=k, json={"status": "scheduled", "publish_at": "2030-01-01T09:00:00Z"}).json()
    assert s["status"] == "scheduled" and s["approved_at"] is None     # scheduled, but the publisher still waits for publish_post
    client.put("/v1/settings/approvals", headers=h, json={"action": "publish_post", "auto_approve": True})
    assert client.patch(f"/v1/posts/{p['id']}", headers=k, json={"status": "published", "live_url": "https://x"}).json()["status"] == "published"
    # a person's approval is recorded
    q = client.post("/v1/posts", headers=h, json={"title": "Mine", "platform": "x", "body": "hi", "status": "in_review"}).json()
    assert client.post(f"/v1/posts/{q['id']}/review", headers=h, json={"decision": "approve"}).json()["approved_at"]
    # API-key callers can't approve thread comments either
    t = client.get("/v1/hub/threads", headers=h).json()[0]
    assert client.patch(f"/v1/hub/threads/{t['id']}", headers=k, json={"status": "approved"}).status_code == 403


def test_platform_cards_settings_seeds_and_manual_stats(client, ws):
    w, h = ws["id"], ws["h"]
    cards = client.get("/v1/hub/platforms", headers=h).json()
    assert [c["card"] for c in cards][:3] == ["blog", "docs", "github"] and len(cards) == 10
    hn = next(c for c in cards if c["card"] == "hacker_news")
    assert hn["posts"] >= 1 and hn["publish_method"] == "one_click"
    li = next(c for c in cards if c["card"] == "linkedin")
    r = client.patch("/v1/hub/platforms/linkedin", headers=h, json={"publish_method": "auto", "enabled": False}).json()
    assert r["publish_method"] == "auto" and r["enabled"] is False
    assert client.get("/v1/hub/platforms", headers=h).json()[-1]["card"] == "linkedin"     # disabled cards sort last
    assert li["reach"] == 0

    post = client.post("/v1/posts", headers=h, json={"title": "Stats", "platform": "linkedin", "body": "x"}).json()
    s = client.put(f"/v1/posts/{post['id']}/stats", headers=h, json={"impressions": 1200, "reactions": 30}).json()
    assert s["metrics"]["impressions"] == 1200 and s["metrics"]["reactions"] == 30
    s = client.put(f"/v1/posts/{post['id']}/stats", headers=h, json={"comments": 4}).json()
    assert s["metrics"]["impressions"] == 1200 and s["metrics"]["comments"] == 4
    assert next(c for c in client.get("/v1/hub/platforms", headers=h).json() if c["card"] == "linkedin")["reach"] == 1200

    # seeds: applied once, the old LinkedIn "5-6 hashtags" seed is gone, re-running adds nothing
    rules = client.get("/v1/playbook", headers=h).json()
    n = len(rules)
    assert any(r["platform"] == "youtube" for r in rules) and any(r["platform"] == "web" for r in rules)
    assert not any("5-6 hashtags" in r["rule"] for r in rules)
    client.get("/v1/hub/platforms", headers=h)
    assert len(client.get("/v1/playbook", headers=h).json()) == n
    # an existing workspace with the old seeds gets them replaced once, keeping edited copies
    owner_sql("delete from company.playbook_changes where workspace_id = %s", (w,))
    owner_sql("""insert into company.playbook_rules (workspace_id, section, platform, position, rule, origin) values
                 (%s,'platform_format','linkedin',0,'Full post. Hook must work in the first ~210 characters. Image in the post. 5-6 hashtags.','seed'),
                 (%s,'platform_format','linkedin',0,'Full post. My edited version.','seed')""", (w, w))
    after = client.get("/v1/hub/platforms", headers=h) and client.get("/v1/playbook", headers=h).json()
    assert not any("5-6 hashtags" in r["rule"] for r in after)
    assert any(r["rule"] == "Full post. My edited version." for r in after)
    assert len(after) == n + 1


def test_live_signals_are_copied_into_threads(client, ws):
    w, h = ws["id"], ws["h"]
    pain = owner_sql("select id from research.pains where workspace_id = %s and key = 'p1'", (w,))[0][0]
    topic = next(t for t in client.get("/v1/hub/topics", headers=h).json() if t["pain_id"] == str(pain))
    tag = owner_sql("insert into signals.tags (workspace_id, name, \"group\", origin_pain_id) values (%s,'OOM','pain',%s) returning id", (w, pain))[0][0]
    now = datetime.now(timezone.utc)
    sig = owner_sql("""insert into signals.signals (workspace_id, platform, title, link, posted_at) values
                       (%s,'reddit','Consumer OOM after backlog','https://www.reddit.com/r/x/comments/abc123/oom/',%s) returning id""", (w, now))[0][0]
    old = owner_sql("""insert into signals.signals (workspace_id, platform, title, link, posted_at) values
                       (%s,'reddit','Old one','https://www.reddit.com/r/x/comments/old1/oom/',%s) returning id""", (w, now - timedelta(days=500)))[0][0]
    owner_sql("insert into signals.signal_tags (workspace_id, signal_id, tag_id) values (%s,%s,%s), (%s,%s,%s)", (w, sig, tag, w, old, tag))
    r = client.portal.call(th.copy_live_signals, w)
    assert r == {"added": 1, "matched": 1}
    assert client.portal.call(th.copy_live_signals, w)["added"] == 0                      # idempotent
    rows = client.get(f"/v1/hub/threads?topic_id={topic['id']}", headers=h).json()
    assert len(rows) == 1 and rows[0]["source"] == "live_signal" and rows[0]["platform"] == "reddit"
    assert rows[0]["last_activity_on"] == date.today().isoformat() or rows[0]["last_activity_on"]


def test_meta_and_series(client, ws):
    h = ws["h"]
    s = client.post("/v1/series", headers=h, json={"name": "Developer pain"}).json()
    assert client.post("/v1/series", headers=h, json={"name": "Developer pain"}).json()["id"] == s["id"]     # one per name
    meta = client.get("/v1/hub/meta", headers=h).json()
    assert {"series", "identities", "members", "topics"} <= set(meta)
    assert any(x["name"] == "Developer pain" for x in meta["series"]) and len(meta["members"]) == 1
    p = client.post("/v1/posts", headers=h, json={"title": "In a series", "platform": "reddit", "series_id": s["id"], "target": "r/dataengineering"}).json()
    assert p["series_name"] == "Developer pain" and p["post_now_url"] == "https://www.reddit.com/r/dataengineering/submit"
    assert len(client.get("/v1/posts?card=reddit", headers=h).json()) >= 1


def test_content_by_problem(client, ws):
    h = ws["h"]
    topic = client.post("/v1/hub/topics", headers=h, json={"kind": "problem", "title": "Matrix problem"}).json()
    client.post("/v1/posts", headers=h, json={"title": "a", "platform": "reddit", "topic_id": topic["id"], "body": "x"})
    p = client.post("/v1/posts", headers=h, json={"title": "b", "platform": "reddit", "topic_id": topic["id"], "body": "y"}).json()
    client.patch(f"/v1/posts/{p['id']}", headers=h, json={"status": "in_review"})
    client.post("/v1/posts", headers=h, json={"title": "c", "platform": "web", "asset_type": "blog", "topic_id": topic["id"], "body": "z"})
    r = client.get("/v1/hub/by-problem", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert any(c["card"] == "blog" for c in body["cards"])
    row = next(x for x in body["problems"] if x["id"] == topic["id"])
    assert row["posts"] == {"reddit": "in_review", "blog": "draft"}                  # furthest status per channel
