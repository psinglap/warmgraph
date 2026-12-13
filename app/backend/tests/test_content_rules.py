"""Content hub rules that need no database or network: thread filters, competitor-owned detection, markers,
post-now links, fact-sheet validation, character counts, publishing checks, playbook seeds."""

from datetime import date
from urllib.parse import parse_qs, urlparse

from warmgraph.content import generator
from warmgraph.content.links import fill_markers, norm_url, open_markers, post_now_url, replace_link
from warmgraph.content.publisher import may_publish
from warmgraph.content.threads import comment_problems, competitor_owner, keep_thread, platform_of, place_of
from warmgraph.defaults import LEGACY_SEEDS, PLATFORM_RULES, seed_rows

TODAY = date(2026, 11, 15)


# ─────────────────────────────────────────── thread filters

def test_keep_only_open_unlocked_recent_threads():
    base = {"url": "https://github.com/a/b/issues/1", "opened_on": date(2025, 1, 1), "last_activity_on": date(2026, 10, 1)}
    assert keep_thread(base, TODAY) == (True, None)
    assert keep_thread({**base, "closed": True}, TODAY) == (False, "closed")
    assert keep_thread({**base, "locked": True}, TODAY) == (False, "locked")
    assert keep_thread({**base, "archived": True}, TODAY) == (False, "locked")
    assert keep_thread({**base, "bot": True}, TODAY) == (False, "bot")
    assert keep_thread({**base, "last_activity_on": date(2025, 11, 1)}, TODAY) == (False, "no activity in 12 months")
    # opened long ago but active recently still counts (last activity decides)
    assert keep_thread({**base, "opened_on": date(2020, 1, 1)}, TODAY)[0]
    assert keep_thread({"url": "x", "opened_on": None, "last_activity_on": None}, TODAY) == (False, "no activity date")
    # timestamps from APIs (epoch seconds, ISO strings) work too
    assert keep_thread({"url": "x", "last_activity_on": "2026-11-01T10:00:00Z"}, TODAY)[0]


def test_same_thread_url_normalises_to_one_row():
    a = norm_url("https://github.com/acme/client/issues/12/")
    b = norm_url("https://github.com/acme/client/issues/12#issuecomment-99")
    c = norm_url("https://github.com/acme/client/issues/12?utm_source=x")
    assert a == b == c == "https://github.com/acme/client/issues/12"
    assert platform_of(a) == "github" and place_of(a) == "acme/client"
    assert place_of("https://www.reddit.com/r/dataengineering/comments/abc/x/") == "r/dataengineering"


# ─────────────────────────────────────────── competitor-owned

COMPS = [{"name": "Streamco", "domain": "streamco.io"}, {"name": "Apache Widget", "domain": "widget.apache.org"},
         {"name": "Fastqueue", "domain": "https://www.fastqueue.com"}]


def test_competitor_owned_by_org_or_domain():
    assert competitor_owner("https://github.com/streamco/streamco-go/issues/3", COMPS) == "Streamco"
    assert competitor_owner("https://github.com/streamcoinc/client/issues/3", COMPS) == "Streamco"        # org starts with the name
    assert competitor_owner("https://github.com/fastqueue/sdk/issues/1", COMPS) == "Fastqueue"            # domain label
    assert competitor_owner("https://github.com/apache/widget/issues/9", COMPS) == "Apache Widget"        # repo named after it, under its org
    assert competitor_owner("https://community.fastqueue.com/t/123", COMPS) == "Fastqueue"                # its own forum


def test_not_competitor_owned():
    assert competitor_owner("https://github.com/someuser/widget/issues/9", COMPS) is None     # a user's repo named like it
    assert competitor_owner("https://github.com/apache/other/issues/9", COMPS) is None
    assert competitor_owner("https://stackoverflow.com/questions/1/streamco-lag", COMPS) is None
    assert competitor_owner("https://github.com/a/b/issues/1", []) is None


# ─────────────────────────────────────────── links and markers

TOPIC = {"blog_url": "https://site.dev/blog/x", "blog_live": False, "code_url": "https://github.com/us/uc", "code_live": True,
         "doc_url": None, "doc_live": False}


def test_markers_fill_only_live_links():
    d = "Here is what we measured: {BLOG} and the code: {CODE}"
    out = fill_markers(d, TOPIC)
    assert "{BLOG}" in out and "https://github.com/us/uc" in out
    assert open_markers(out) == ["{BLOG}"]
    assert open_markers(fill_markers(d, {**TOPIC, "blog_live": True})) == []


def test_link_move_follows_into_drafts():
    d = "We measured it here: https://site.dev/preview/x"
    assert replace_link(d, "https://site.dev/preview/x", "https://site.dev/blog/x", "blog", live=True).endswith("https://site.dev/blog/x")
    assert replace_link(d, "https://site.dev/preview/x", "https://site.dev/blog/x", "blog", live=False).endswith("{BLOG}")
    assert replace_link(d, None, "https://a", "blog", True) == d


def test_post_now_links():
    hn = post_now_url("hacker_news", "Show HN: A thing & more", "https://site.dev/blog/x?a=1")
    q = parse_qs(urlparse(hn).query)
    assert hn.startswith("https://news.ycombinator.com/submitlink?")
    assert q["u"] == ["https://site.dev/blog/x?a=1"] and q["t"] == ["Show HN: A thing & more"]
    assert post_now_url("hacker_news", "t", None) is None
    so = "https://stackoverflow.com/questions/123/how"
    assert post_now_url("stack_overflow", "t", None, so) == so
    assert post_now_url("reddit", "t", None, "r/dataengineering") == "https://www.reddit.com/r/dataengineering/submit"
    assert post_now_url("linkedin", "t", "https://a") is None


# ─────────────────────────────────────────── fact sheet

FACTS = [{"id": "F1", "claim": "Memory stayed under 250 MiB through a 7-million-record backlog", "source": "results/summary.json"},
         {"id": "F2", "claim": "Blog link: https://site.dev/blog/x", "source": "Topic link (live)"}]


def test_fact_sheet_validation_flags_unsourced_numbers_links_and_ids():
    ok = "Memory stayed under 250 MiB through a 7-million-record backlog. Read it: https://site.dev/blog/x"
    assert generator.validate_against_facts(ok, FACTS, ["F1", "F2"]) == []
    bad = "Memory stayed under 120 MiB, 3x faster. See https://elsewhere.dev/post"
    issues = generator.validate_against_facts(bad, FACTS, ["F1", "F9"])
    assert any("120" in i for i in issues)
    assert any("3" in i for i in issues)
    assert any("elsewhere.dev" in i for i in issues)
    assert any("F9" in i for i in issues)
    # list numbering and single digits are not claims
    assert generator.validate_against_facts("1. Run it\n2. Check it", FACTS) == []


def test_shape_result_keeps_only_sheet_rows_and_hooks():
    data = {"hooks": ["Hook A", "Hook B"], "recommended": 1, "why_recommended": "names the problem", "title": "T",
            "body": "Hook B\n\nMemory stayed under 250 MiB through a 7-million-record backlog.",
            "variant_body": "Hook B\n\nLinks in the first comment 👇", "first_comment": "Blog: https://site.dev/blog/x",
            "facts_used": ["F1"]}
    out = generator.shape_result("linkedin", data, FACTS, "https://site.dev/blog/x")
    assert [h["text"] for h in out["hooks"] if h["kind"] == "hook"] == ["Hook A", "Hook B"]
    assert next(h for h in out["hooks"] if h.get("recommended"))["text"] == "Hook B"
    assert any(h["kind"] == "variant" and h["first_comment"] for h in out["hooks"])
    assert {f["id"]: f["used"] for f in out["fact_sheet"]} == {"F1": True, "F2": False}
    assert set(out["fact_sheet"][0]) >= {"claim", "source"}
    assert out["issues"] == []
    hn = generator.shape_result("hacker_news", {**data, "title": "Show HN: X"}, FACTS, "https://site.dev/blog/x")
    assert any(h["kind"] == "title" for h in hn["hooks"])
    assert next(h for h in hn["hooks"] if h["kind"] == "post_now")["url"].startswith("https://news.ycombinator.com/submitlink")


def test_counts():
    li = generator.counts("linkedin", "A" * 200 + "\n\nbody")
    assert li["hook"] == 200 and li["hook_fits"]
    assert not generator.counts("linkedin", "A" * 250)["hook_fits"]
    x = generator.counts("x", "one https://example.com/a/very/long/path/that/is/long\n---\n" + "b" * 281)
    assert x["posts"][0]["chars"] == len("one ") + 23 and x["posts"][0]["fits"]
    assert not x["posts"][1]["fits"]
    assert not generator.counts("hacker_news", "", "t" * 81)["title_fits"]


# ─────────────────────────────────────────── comments, publishing, seeds

def test_comment_rules():
    assert comment_problems("Have you tried lowering the batch size?\nWe measured this case: {BLOG}", False) == []
    assert comment_problems("See https://site.dev/x", False)                              # typed links
    assert comment_problems("Try this.\nMeasured: {CODE}", True)                          # competitor-owned: no link
    assert comment_problems("{BLOG} shows it.\nThen tune the batch size.", False)         # link only in the last line


def test_publish_checks():
    assert may_publish({"is_clear": False, "approved_at": "x", "method": "auto"}, True)[0] is False
    assert may_publish({"is_clear": True, "approved_at": None, "method": "auto"}, False) == (False, "waiting for a person to approve it")
    assert may_publish({"is_clear": True, "approved_at": None, "method": "auto"}, True)[0] is True
    assert may_publish({"is_clear": True, "approved_at": "x", "method": "manual"}, False)[0] is False
    assert may_publish({"is_clear": True, "approved_at": "x", "method": None}, False)[0] is True


def test_seeds_cover_every_platform_without_customer_values():
    assert set(PLATFORM_RULES) >= {"linkedin", "x", "reddit", "hacker_news", "stack_overflow", "devto", "youtube", "github", "web"}
    texts = [r[3] for r in seed_rows()]
    assert len(texts) == len(set(texts))
    assert not any("5-6 hashtags" in t or "5–6 hashtags" in t for t in texts)
    assert not set(texts) & set(LEGACY_SEEDS)
    assert not any(w in t.lower() for t in texts for w in ("acme stream", "globex", "kafka", "redpanda"))


def test_mcp_has_content_hub_tools():
    import asyncio

    from warmgraph.mcp_server import mcp
    tools = {t.name for t in asyncio.run(mcp.list_tools())}
    assert {"list_topics", "list_threads", "save_thread_draft"} <= tools
