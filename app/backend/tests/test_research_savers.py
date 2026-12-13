"""Market-map savers against the local Postgres, with fixture JSON shaped like each phase's model output and
script results (no network, no model)."""

import asyncio
import json
import uuid

from warmgraph import research
from warmgraph.db import close_pools, fetch, fetch_one, owner, scalar, tenant
from warmgraph.research_pulls import Pulls

SRC = lambda url, label="VENDOR", d="2026-07-02": {"url": url, "label": label, "date": d}  # noqa: E731

PRODUCT = {"name": "Acme", "product_name": "Acme Stream", "open_source_relation": "built on the open-source Foo project",
           "category": "event streaming", "one_liner": "Fast logs", "product_type": "dev_infra", "regions": ["US", "EU"],
           "strong_today": ["Low tail latency [https://acme.test/bench]"], "missing": ["Kafka API (in progress)"], "voice": "plain, technical",
           "own_repos": ["https://github.com/acme/foo", "acme/foo-sdk"], "own_benchmarks": ["https://acme.test/bench", "not found"],
           "claims": [{"text": "p99 under 3 ms", "number": "3 ms", "source": SRC("https://acme.test/bench")}],
           "standard_lines": [{"topic": "Hosting", "text": "Runs on AWS or GCP."}],
           "listen_for": [{"name": "Consumer lag", "phrases": ["consumer lag", "Lag Spikes", "x"]}, {"name": "Empty", "phrases": []}],
           "so_tags": ["apache-kafka"], "devto_tags": [], "subreddits": ["r/apachekafka"], "category_terms": ["event streaming"], "gaps": []}
COMPETITORS = {"competitors": [{"name": "Kafka", "domain": "kafka.apache.org", "group": "incumbent", "summary": "s", "pricing_model": "", "strengths": "",
                "weaknesses": "", "where_we_win": "", "where_we_lose": "", "landmines": "", "x_url": "", "linkedin_url": "", "rss_url": "",
                "source": SRC("https://kafka.apache.org", "V", "")}], "gaps": []}
ADOPTION = {"headline": "h", "incumbent": "Kafka", "repos": [], "packages": [],
            "anchors": [{"value": "80%", "label": "of the Fortune 100", "note": "site claim", "source": SRC("https://kafka.apache.org/powered", "VENDOR", "2026-03")}],
            "gaps": []}
ADOPTION_SCRIPT = {"repos": [{"slug": "apache/kafka", "vendor": "Kafka", "own": False, "stars": 30000, "forks": 14000, "url": "https://github.com/apache/kafka",
                              "growth_12m_pct": 8.5, "history": []},
                             {"slug": "acme/foo", "vendor": "Acme", "own": True, "stars": 4000, "forks": 300, "url": "https://github.com/acme/foo",
                              "growth_12m_pct": 31.0, "history": [("2025-01-01", 1), ("2026-11-15", 4000)]}],
                   "packages": [{"name": "kafka-python", "registry": "PyPI", "vendor": "Kafka", "own": False, "monthly": 9000000,
                                 "last_release": "2023-01-01", "url": "https://pypistats.org/packages/kafka-python"}]}
PAINS = {"headline": "h", "pains": [{"key": "lag", "name": "Consumer lag", "summary": "Lag spikes after rebalances", "volume_note": "common in client repos",
         "urls": ["https://github.com/x/y/issues/1/", "https://stackoverflow.com/q/9", "https://made.up/not-in-items"],
         "fit": "solved", "fit_reason": "r", "our_answer": "a", "proof": "hold until numbers exist", "where_to_engage": "w", "phrases": ["consumer lag", "lag spikes"],
         "blog_title": "Why consumer lag spikes", "blog_angle": "measure it", "repo_name": "lag-repro", "repo_idea": "reproduces lag"}], "gaps": []}
PAIN_ITEMS = [{"url": "https://github.com/x/y/issues/1", "title": "Lag", "date": "2026-01-20", "source": "github", "author": "ana"},
              {"url": "https://stackoverflow.com/q/9", "title": "Lag?", "date": "2026-02-01", "source": "stack_overflow", "author": "bo"}]
BENCH = {"headline": "h", "decision_metrics": [{"name": "p99 latency", "unit": "ms", "better": "lower", "winning": True}],
         "results": [{"vendor": "Acme Stream", "own": True, "metric": "p99 latency", "low": 2.9, "high": 2.5, "unit": "ms", "conditions": "1 KB",
                      "hardware": "16 vCPU", "label": "VENDOR", "source": SRC("https://acme.test/bench")},
                     {"vendor": "Apache Kafka · Confluent", "own": False, "metric": "p99 latency", "low": 5, "high": 40, "unit": "ms", "conditions": "",
                      "hardware": "", "label": "COMPETITOR_RUN", "source": SRC("https://confluent.test/bench")},
                     {"vendor": "NATS", "own": False, "metric": "p99 latency", "low": 0, "high": 0, "unit": "ms", "conditions": "", "hardware": "",
                      "label": "UNVERIFIED", "source": SRC("", "UNVERIFIED", "")}],
         "tiles": [{"value": "16×", "metric": "lower p99 than Kafka", "comparison": "2.5 vs 40 ms", "traceable": True, "source": SRC("https://acme.test/bench")},
                   {"value": "-80%", "metric": "cost", "comparison": "", "traceable": True, "source": SRC("", "UNVERIFIED", "")}],
         "attributes": [{"vendor": "Acme Stream", "own": True, "attribute": "Kafka API", "value": "In progress", "rating": "tradeoff"},
                        {"vendor": "Kafka", "own": False, "attribute": "Kafka API", "value": "Native", "rating": "strength"}],
         "heat": [{"vendor": "Kafka", "industry": "Banking", "level": "H", "logo_count": 12, "region": "Global", "source": SRC("https://kafka.apache.org/powered")}],
         "to_run": [{"name": "p99 at 1 GB/s", "metric": "p99 latency", "versus": ["Kafka", ""], "why": "buyers ask", "how": "OMB on 3 nodes"}],
         "gaps": []}
USE_CASES = {"headline": "h", "axis_x_label": "latency budget (ms)", "axis_y_label": "hot retention (hours)",
             "use_cases": [{"key": "fraud", "name": "Fraud features", "job": "j", "result": "win", "tier": "pitch_now", "axis_x": 20, "axis_x_text": "~20 ms",
                            "axis_y": 72, "axis_y_text": "~3 days", "budget_source": "", "includes": ["scoring"], "needs_feature": "",
                            "industries": ["Banking", "Nope"], "phrases": ["fraud stream"]}], "gaps": []}
PEOPLE_SCRIPT = [{"login": "ana", "name": "Ana", "company": "@Globex", "location": "Pune", "followers": 120, "bio": "",
                  "links": ["https://www.linkedin.com/in/ana-x/", "https://ana.dev"], "kinds": ["contributor"], "facts": []}]
PEOPLE = {"subtitle": "2 people", "people": [
    {"name": "Ana", "login": "ana", "company": "Globex Payments", "role": "SRE", "relationship": "contributor", "what_they_did": "Fixed #12",
     "what_they_did_url": "https://github.com/acme/foo/pull/12", "first_step": "Thank her", "contact_first": True,
     "linkedin_url": "https://www.linkedin.com/in/ana-x/", "x_url": "", "bluesky_url": "", "site": "", "location": "", "source": SRC("https://github.com/ana", "V", ""),
     "role_kind": "champion", "why_them": "hit lag", "opener": "Saw your lag issue", "seniority": 9, "team": "Payments",
     "profiles": [{"kind": "talk", "url": "https://conf.test/ana", "label": "Talk"}, {"kind": "x", "url": "not a url", "label": ""}]},
    {"name": "Bo", "login": "", "company": "Initech", "role": "Writer", "relationship": "voice", "what_they_did": "Blog", "what_they_did_url": "https://bo.test",
     "first_step": "Read", "contact_first": False, "linkedin_url": "https://www.linkedin.com/in/made-up/", "x_url": "https://x.com/bo", "bluesky_url": "",
     "site": "", "location": "", "source": SRC("https://bo.test", "INDEP", "")}], "gaps": []}
ACCOUNTS = {"accounts": [{"name": "Globex", "domain": "globex-{tag}.com", "aliases": ["Globex Corp"], "country": "US", "industry": "Banking", "priority": 5,
             "stack": "Kafka", "stack_source": SRC("https://globex.test/blog", "V", "2026-05"), "leader_name": "Cy", "leader_title": "CTO", "leader_conf": "V",
             "workload": "card events", "pitch": "p", "usecase_keys": ["fraud"], "website": "https://globex.test", "hq": "Austin, US",
             "employee_range": "1,001-5,000", "funding_stage": "not found", "tech_stack": ["Kafka", "Go"], "why_now": "new lag post", "fit_score": 140,
             "problem_keys": ["lag", "nope"], "people": ["ana"], "signal_urls": ["https://github.com/x/y/issues/1/"],
             "enrichment": [{"field": "hq", "value": "Austin", "url": "https://globex.test/about", "date": "2026-01", "conf": "V"}],
             "signals": [{"type": "eng_blog", "text": "Kafka at Globex", "url": "https://globex.test/blog/{tag}", "month": "2026-05"},
                         {"type": "news", "text": "no month", "url": "https://globex.test/news/{tag}", "month": ""}]}], "gaps": []}


def test_savers_fill_every_map_table():
    async def run():
        tag = uuid.uuid4().hex[:6]
        async with owner() as conn:
            ws = await scalar(conn, "insert into core.workspaces (name, slug, domain) values ('Acme', %s, %s) returning id", (f"rs-{tag}", f"rs{tag}.com"))
        try:
            async with tenant(ws) as conn:
                await research.save_product(conn, ws, PRODUCT)
                await research.save_product(conn, ws, PRODUCT)        # refresh keeps one claim
                prof = await fetch_one(conn, "select * from company.profiles where workspace_id = %s", (ws,))
                assert prof["product_name"] == "Acme Stream" and prof["regions"] == ["US", "EU"]
                assert prof["own_repos"] == ["acme/foo", "acme/foo-sdk"] and prof["own_benchmarks"] == ["https://acme.test/bench"]
                assert prof["strong_today"] and prof["missing"] and prof["voice"] and prof["open_source_relation"]
                assert await scalar(conn, "select count(*) from company.claims") == 1
                assert str(await scalar(conn, "select published_on from research.sources where url = 'https://acme.test/bench'")) == "2026-07-02"
                tags = await fetch(conn, """select t.name, t."group"::text g, array_agg(p.phrase order by p.phrase) ph from signals.tags t
                                            join signals.tag_phrases p on p.tag_id = t.id group by 1, 2""")
                assert [(t["name"], t["g"], t["ph"]) for t in tags] == [("Consumer lag", "topic", ["consumer lag", "lag spikes"])]
                assert await scalar(conn, "select topic from signals.platform_topics where platform = 'reddit'") == "apachekafka"

                await research.save_competitors(conn, ws, COMPETITORS)
                await research.save_adoption(conn, ws, ADOPTION, ADOPTION_SCRIPT)
                rows = await fetch(conn, "select subject, metric, value::float v, own, competitor_id is not null linked from research.adoption_metrics")
                assert {(r["subject"], r["metric"]) for r in rows} >= {("apache/kafka", "github_stars"), ("acme/foo", "stars_growth_12m_pct"),
                                                                      ("acme/foo", "stars_series"), ("kafka-python · PyPI", "downloads_30d")}
                assert all(r["linked"] != r["own"] for r in rows)
                assert await scalar(conn, "select count(*) from research.market_anchors") == 1

                sid = await scalar(conn, """insert into signals.signals (workspace_id, platform, title, link, author_handle)
                                            values (%s,'github','Lag','https://github.com/x/y/issues/1','ana') returning id""", (ws,))
                items = [{**PAIN_ITEMS[0], "signal_id": sid}, PAIN_ITEMS[1]]
                await research.save_pains(conn, ws, PAINS, {"items": items, "counts": {"lag": {"github": {2025: 12, 2026: 9}, "stack_overflow": {2025: 4}}}})
                await research.save_pains(conn, ws, PAINS, {"items": items})          # refresh doesn't duplicate examples
                p = await fetch_one(conn, "select * from research.pains where key = 'lag'")
                assert p["volume_note"] == "common in client repos" and p["from_signals"] and p["signals_matched"] == 1
                assert (p["blog_title"], p["repo_name"]) == ("Why consumer lag spikes", "lag-repro")
                assert await scalar(conn, "select count(*) from research.pain_exemplars") == 2                # only URLs from the items
                assert await scalar(conn, "select count(*) from research.pain_signals") == 1
                assert await scalar(conn, "select sum(count) from research.pain_counts") == 25

                await research.save_benchmarks(conn, ws, BENCH)
                b = {r["vendor"]: r for r in await fetch(conn, "select vendor, value_low::float lo, value_high::float hi, competitor_id, label::text from research.benchmarks")}
                assert (b["Acme Stream"]["lo"], b["Acme Stream"]["hi"], b["Acme Stream"]["competitor_id"]) == (2.5, 2.9, None)
                kafka = await scalar(conn, "select id from company.competitors where name = 'Kafka'")
                assert b["Apache Kafka · Confluent"]["competitor_id"] == kafka       # matched to the existing competitor
                assert b["NATS"]["lo"] is None                                         # "no comparable result published"
                tiles = await fetch(conn, "select value, traceable from research.headline_tiles order by position")
                assert [(t["value"], t["traceable"]) for t in tiles] == [("16×", True), ("-80%", False)]
                assert await scalar(conn, "select count(*) from research.competitor_attributes where competitor_id is null") == 1
                assert await scalar(conn, "select level::text from research.competitor_industry_heat") == "H"
                assert await scalar(conn, "select versus from research.benchmark_suggestions") == ["Kafka"]

                await research.save_use_cases(conn, ws, USE_CASES)
                u = await fetch_one(conn, "select axis_x_value::float x, axis_y_text, budget_source, includes, needs_feature from research.use_cases")
                assert u == {"x": 20.0, "axis_y_text": "~3 days", "budget_source": "practitioner norm", "includes": ["scoring"], "needs_feature": None}
                assert await scalar(conn, "select axis_x_label from company.profiles") == "latency budget (ms)"

                await research.save_people(conn, ws, PEOPLE, PEOPLE_SCRIPT)
                acc = json.loads(json.dumps(ACCOUNTS).replace("{tag}", tag))
                await research.save_accounts(conn, ws, acc)
                people = {p["full_name"]: p for p in await fetch(conn, """select full_name, person_type::text, linkedin_url, linkedin_mark, contact_first,
                          target_account_id, email, x_handle from crm.people where person_type <> 'leader'""")}
                aid = await scalar(conn, "select id from crm.accounts where name = 'Globex'")
                assert people["Ana"]["linkedin_mark"] == "self" and people["Ana"]["target_account_id"] == aid   # matched after accounts were saved
                assert people["Bo"]["linkedin_url"] is None and people["Bo"]["linkedin_mark"] == "search"         # not self-listed → search link
                assert people["Bo"]["x_handle"] == "bo" and people["Bo"]["person_type"] == "voice"
                assert all(p["email"] is None for p in people.values())
                sigs = await fetch(conn, "select to_char(posted_at, 'YYYY-MM') m from signals.signals where account_id = %s and kind = 'account_event'", (aid,))
                assert [s["m"] for s in sigs] == ["2026-05"]                                       # the signal without a month is dropped
                assert await scalar(conn, "select workload from crm.accounts where id = %s", (aid,)) == "card events"
                a = await fetch_one(conn, "select * from crm.accounts where id = %s", (aid,))
                assert (a["hq"], a["employee_range"], a["funding_stage"], a["fit_score"], a["tech_stack"]) == ("Austin, US", "1,001-5,000", None, 100, ["Kafka", "Go"])
                assert a["enrichment"][0]["conf"] == "V" and a["enriched_at"] is not None
                assert await scalar(conn, "select count(*) from crm.account_pains where account_id = %s", (aid,)) == 1
                assert await scalar(conn, "select account_id from signals.signals where id = %s", (sid,)) == aid    # its signal now points at it
                ana = await fetch_one(conn, "select * from crm.people where full_name = 'Ana'")
                assert (ana["role_kind"], ana["seniority"], ana["opener"], ana["team"]) == ("champion", 5, "Saw your lag issue", "Payments")
                assert [x["kind"] for x in ana["profiles"]] == ["github", "talk"]                              # bad URLs dropped
                assert await scalar(conn, "select person_id from signals.signals where id = %s", (sid,)) == ana["id"]
                await research.save_people(conn, ws, PEOPLE, PEOPLE_SCRIPT)                        # refresh updates, no duplicates
                assert await scalar(conn, "select count(*) from crm.people where person_type <> 'leader'") == 2

                pr = await scalar(conn, """insert into research.map_runs (workspace_id) values (%s) returning id""", (ws,))
                phr = await scalar(conn, """insert into research.map_phase_runs (workspace_id, run_id, phase_no, phase_key) values (%s,%s,1,'adoption') returning id""", (ws, pr))
                pulls = Pulls()
                pulls.add("github", "profile ana", {"login": "ana", "email": "ana@globex.test"})
                await research._flush_pulls(conn, ws, phr, pulls)
                payload = await scalar(conn, "select payload from research.raw_pulls where phase_run_id = %s", (phr,))
                assert payload == {"login": "ana"}                                                 # never keeps e-mails
        finally:
            async with owner() as conn:
                await conn.execute("delete from core.workspaces where id = %s", (ws,))
            await close_pools()
    asyncio.run(run())


def test_order_and_phase_numbers_are_unique():
    assert research.ORDER[0] == "product" and set(research.ORDER) | {"use_cases"} == set(research.PHASES) == set(research.SAVERS)
    assert research.ORDER == research.BEFORE_SIGNALS + research.AFTER_SIGNALS
    nos = [p["no"] for p in research.PHASES.values()]
    assert len(set(nos)) == len(nos) and all(0 <= n <= 18 for n in nos)
    for spec in research.PHASES.values():                    # every prompt formats with the shared context
        spec["prompt"].format(**{k: "x" for k in ("url", "name", "product", "category", "product_type", "regions_rule", "regions_text",
                                                  "competitors", "own_repos", "own_benchmarks", "industries", "usecase_keys", "winning",
                                                  "solved", "accounts", "problems")}, n=1)
