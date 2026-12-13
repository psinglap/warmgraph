"""Pure helpers of the market map: query building, count parsing, alias matching, open-model labels."""

import asyncio
from datetime import date

import httpx
import respx

from warmgraph.research import downgrade_unbacked, _same_vendor, _social
from warmgraph.research_pulls import (Api, Pulls, company_parts, gh_issue_query, growth_pct, is_bot, linkedin_search_url,
                                      match_account, norm_company, pain_counts, parse_day, parse_month, repo_slug, total_count)


def test_repo_slug():
    assert repo_slug("https://github.com/acme/engine/tree/main/x") == "acme/engine"
    assert repo_slug("github.com/acme/engine.git") == "acme/engine"
    assert repo_slug("acme/engine") == "acme/engine"
    assert repo_slug("https://acme.com/engine") is None
    assert repo_slug("") is None


def test_dates_and_months():
    assert parse_day("2026-07-02") == date(2026, 7, 2)
    assert parse_day("2026-07") == date(2026, 7, 1)
    assert parse_day("2026") == date(2026, 1, 1)
    assert parse_day("2026-02-30") is None
    assert parse_day("not found") is None
    assert parse_month("2026-7") == "2026-07"
    assert parse_month("2026-13") is None and parse_month("") is None


def test_issue_query_is_issues_only_by_year_and_capped():
    q = gh_issue_query(["consumer lag", 'rebalance "storm"', "a", "b", "c", "d"], ["o/r1", "o/r2"], 2025)
    assert q.startswith('"consumer lag" OR "rebalance storm"')
    assert q.count(" OR ") == 4                                   # at most 5 phrases
    assert "is:issue created:2025-01-01..2025-12-31" in q and "repo:o/r1 repo:o/r2" in q
    long = gh_issue_query(["x" * 40] * 5, [f"org/repo-{i:02d}" for i in range(30)], 2024)
    assert len(long) <= 256


def test_count_parsing():
    assert total_count({"total_count": 747, "items": []}) == 747
    assert total_count({"total": 77, "quota_remaining": 200}) == 77
    assert total_count({"message": "rate limited"}) is None
    assert total_count(None) is None


def test_company_normalising_and_anchored_alias_match():
    assert norm_company("@Globex Inc.") == "globex"
    assert norm_company("https://www.initech.io") == "initech"
    assert company_parts("@acme, ex-@globex / Initech GmbH") == ["acme", "initech"]
    aliases = {"Globex": "A1", "globex.com": "A1", "Initech": "A2", "AB": "A3", "Umbrella Corp": "A4"}
    assert match_account("Globex Payments", aliases) == "A1"           # alias at the start, then a word break
    assert match_account("@initech", aliases) == "A2"
    assert match_account("NotGlobex", aliases) is None                # anchored: not inside another word
    assert match_account("Globexian Labs", aliases) is None
    assert match_account("ab", aliases) is None                       # too-short aliases never match
    assert match_account("ex-Globex", aliases) is None                # former employers are not current companies
    assert match_account("Umbrella", aliases) == "A4"
    assert match_account(None, aliases) is None


def test_small_helpers():
    assert linkedin_search_url("Ana Li", "Globex").endswith("keywords=Ana%20Li%20Globex")
    assert is_bot("dependabot[bot]") and is_bot("x", "Bot") and not is_bot("ana")
    assert growth_pct(1300, 1000) == 30.0 and growth_pct(10, 0) is None and growth_pct(10, None) is None
    assert _same_vendor("Apache Kafka · Confluent", "Confluent") and not _same_vendor("Redpanda", "Pandas")
    s = _social(["https://www.linkedin.com/in/ana/", "https://bsky.app/profile/ana", "https://x.com/ana", "https://ana.dev"])
    assert s == {"linkedin": "https://www.linkedin.com/in/ana/", "bluesky": "https://bsky.app/profile/ana", "x": "https://x.com/ana", "site": "https://ana.dev"}


def test_open_model_sources_without_evidence_become_unverified():
    data = {"claims": [{"text": "a", "source": {"url": "https://acme.com/bench", "label": "VENDOR", "date": ""}},
                       {"text": "b", "source": {"url": "https://made-up.example/x", "label": "INDEP", "date": ""}}]}
    out = downgrade_unbacked(data, "[PAGE https://acme.com/bench]\n...")
    assert out["claims"][0]["source"]["label"] == "VENDOR"
    assert out["claims"][1]["source"]["label"] == "UNVERIFIED"


@respx.mock
def test_pain_counts_from_github_and_stack_exchange(monkeypatch):
    async def no_wait(_s):
        return None
    monkeypatch.setattr("warmgraph.research_pulls.asyncio.sleep", no_wait)
    respx.get("https://api.github.com/search/issues").mock(side_effect=[
        httpx.Response(200, json={"total_count": 12, "items": [{"title": "t"}]}),
        httpx.Response(403, headers={"x-ratelimit-remaining": "0", "x-ratelimit-reset": "9999999999"}, json={"message": "rate limit"}),
    ])
    respx.get("https://api.stackexchange.com/2.3/search/advanced").mock(return_value=httpx.Response(200, json={"total": 4, "quota_remaining": 100}))

    async def run():
        pulls = Pulls()
        api = Api(pulls, "")
        try:
            return await pain_counts(api, [{"key": "lag", "phrases": ["consumer lag"]}], ["o/r"], [2025, 2026]), pulls
        finally:
            await api.close()
    counts, pulls = asyncio.run(run())
    assert counts == {"lag": {"github": {2025: 12}, "stack_overflow": {2025: 4, 2026: 4}}}
    assert any("rate limit" in g for g in pulls.gaps)                  # recorded as a gap, not an error
    assert any(p[0] == "github" for p in pulls.items) and any(p[0] == "stackexchange" for p in pulls.items)
