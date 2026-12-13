"""Warm network: LinkedIn CSV parsing, alias matching (incl. false positives) and seniority ranking. No database."""

import pytest

from warmgraph.network import (build_matchers, domain_stem, is_technical, match_company, match_flags, normalize_linkedin,
                               parse_connections, seniority)

CSV = """Notes:
"When exporting your connection data, you may notice that some of the email addresses are missing. You will only see email addresses for connections who have allowed their connections to see or download their email address using this setting https://www.linkedin.com/psettings/privacy/email. You can learn more here https://www.linkedin.com/help/linkedin/answer/261"

First Name,Last Name,URL,Email Address,Company,Position,Connected On
Ana,Lopez,https://www.linkedin.com/in/ana-lopez-1/,ana@northwind.example,Northwind Traders,VP Engineering,12 Mar 2024
Ben,Okafor,https://www.linkedin.com/in/benokafor,,Northwind,Staff Software Engineer,01 Jan 2023
Cleo,Ng,https://www.linkedin.com/in/cleo-ng,,,Student,05 Feb 2022
Dev,Rao,,dev@x.example,Globex,CTO,05 Feb 2022
Ana,Lopez,https://www.linkedin.com/in/ana-lopez-1,,Northwind Traders,VP Engineering,12 Mar 2024
Eli,Stone,https://linkedin.com/in/ELI-STONE?trk=x,,"Initech, Inc.",Head of Platform,"03 Apr 2021"
"""


def test_parse_skips_preamble_and_drops_rows():
    p = parse_connections("﻿" + CSV)
    assert p.total == 6
    assert p.no_company == 1          # Cleo
    assert p.no_link == 1             # Dev
    assert p.duplicates == 1          # Ana twice (trailing slash differs)
    assert [r.full_name for r in p.rows] == ["Ana Lopez", "Ben Okafor", "Eli Stone"]
    ana = p.rows[0]
    assert ana.url == "https://www.linkedin.com/in/ana-lopez-1"
    assert ana.email == "ana@northwind.example" and ana.connected_on.isoformat() == "2024-03-12"
    assert p.rows[1].email is None
    assert p.rows[2].url == "https://www.linkedin.com/in/eli-stone" and p.rows[2].company == "Initech, Inc."


def test_parse_without_preamble_and_rejects_other_files():
    p = parse_connections("First Name,Last Name,URL,Email Address,Company,Position,Connected On\nA,B,https://www.linkedin.com/in/ab,,Acme,CTO,\n")
    assert len(p.rows) == 1 and p.rows[0].connected_on is None
    with pytest.raises(ValueError):
        parse_connections("name,email\nx,y\n")


def test_normalize_linkedin():
    assert normalize_linkedin("http://uk.linkedin.com/in/Foo/") == "https://www.linkedin.com/in/foo"
    assert normalize_linkedin("https://example.com/in/foo") == ""


ACCOUNTS = [
    {"id": "a1", "name": "Northwind Traders", "domain": "northwind.example"},
    {"id": "a2", "name": "Glean", "domain": "glean.com"},
    {"id": "a3", "name": "Initech", "domain": None},
    {"id": "a4", "name": "Acme", "domain": "acme.io"},
    {"id": "a5", "name": "Acme Cloud", "domain": "acmecloud.dev"},
]
ALIASES = [{"account_id": "a3", "alias": "Initrode"}]
M = build_matchers(ACCOUNTS, ALIASES)


@pytest.mark.parametrize("company,expected,exact", [
    ("Northwind Traders", "a1", True),
    ("Northwind", "a1", True),                       # domain stem
    ("NORTHWIND TRADERS LTD", "a1", True),          # legal suffix stripped
    ("Glean", "a2", True),
    ("Glean Technologies, Inc.", "a2", True),
    ("Glean Labs Europe", "a2", False),             # prefix only: needs review
    ("Gleaner Corp", None, None),                    # anchored + word boundary: not Glean
    ("The Glean Company", None, None),              # anchored at the start
    ("Initrode GmbH", "a3", True),                  # alias table
    ("Acme Cloud", "a5", True),                     # longest alias wins
    ("Acme", "a4", True),
    ("Acme Bank of Ohio", "a4", False),             # same-name company: matched, flagged for review
    ("", None, None),
])
def test_alias_matching(company, expected, exact):
    m = match_company(company, M)
    assert (m.account_id if m else None) == expected
    if m:
        assert m.exact is exact


def test_false_positive_flags():
    assert any("same company" in f for f in match_flags({"exact": False, "matched_on": "Acme", "title": "Teller"}))
    assert any("Short name" in f for f in match_flags({"exact": True, "matched_on": "Acme", "title": "CTO"}))
    assert any("left" in f for f in match_flags({"exact": True, "matched_on": "Northwind Traders", "title": "Ex-Northwind, now advising"}))
    assert match_flags({"exact": True, "matched_on": "Northwind Traders", "title": "VP Engineering"}) == []


def test_domain_stem():
    assert domain_stem("www.northwind.co.uk") == "northwind"
    assert domain_stem("acme.io") == "acme"
    assert domain_stem("x.io") is None and domain_stem(None) is None


@pytest.mark.parametrize("title,rank", [
    ("CTO", 1), ("Co-founder & CTO", 1), ("Chief Data Officer", 1), ("Chief Executive Officer", 1),
    ("VP Engineering", 2), ("SVP, Infrastructure", 2), ("Head of Platform", 2), ("General Manager, EMEA", 2),
    ("Director of Engineering", 3), ("Distinguished Engineer", 3),
    ("Principal Engineer", 4), ("Staff Software Engineer", 4), ("Tech Lead", 4), ("Engineering Manager", 4),
    ("Software Engineer", None), ("Account Executive", None), ("", None), (None, None),
])
def test_seniority(title, rank):
    assert seniority(title) == rank


def test_technical_titles():
    assert is_technical("Staff Software Engineer") and is_technical("Head of Platform") and is_technical("CTO")
    assert is_technical("Data Infrastructure Lead") and is_technical("SRE")
    assert not is_technical("Account Executive") and not is_technical("Head of Sales")
