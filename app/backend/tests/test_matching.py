from warmgraph.signals.adapters import Candidate
from warmgraph.signals.matching import Tag, Terms, match, passes_traction

# Neutral example workspace: a product for "widget queues". No real customer's words here.
ALL = {"reddit", "hacker_news", "github", "devto", "stack_overflow", "youtube", "x", "linkedin"}
lag = Tag("1", "Queue backlog", "pain", "high", False, ["queue backlog", "stuck jobs"], [], ALL)
mention = Tag("2", "Mention", "us", "high", False, ["Acme Widgets", "acmewidgets"], ["acme anvil"], ALL)
cost = Tag("3", "Vendor cost", "pain", "high", False, ["widget bill"], ["bill murray"], {"reddit"})
agents = Tag("4", "AI agents", "adjacent", "medium", False, ["agent memory", "tool calls"], [], ALL,
             audience=["agent", "llm"], context=["queue", "event"])
TERMS = Terms(strong=["widgetq", "message broker"], context=["worker", "throughput"])


def c(title, text="", platform="reddit", **kw):
    return Candidate(platform=platform, link="https://x/1", title=title, text=text, **kw)


def test_phrase_needs_category_and_context():
    assert match(c("Our widgetq queue backlog keeps growing", "the worker pool is behind"), [lag], TERMS)
    # phrase present but nothing on-category: not a match
    assert not match(c("Queue backlog at the coffee shop"), [lag], TERMS)
    # category word but no workspace context word: not a match
    assert not match(c("widgetq queue backlog", "so slow"), [lag], TERMS)


def test_no_workspace_context_terms_means_context_passes():
    # There is no hidden default word list: with no context words configured, only the category word is needed.
    terms = Terms(strong=["widgetq"])
    assert match(c("widgetq queue backlog", "so slow"), [lag], terms)
    assert not match(c("queue backlog", "so slow"), [lag], terms)
    # Nothing configured at all: phrase alone is enough.
    assert match(c("queue backlog", "so slow"), [lag], Terms())


def test_own_terms_need_audience_and_context_not_category():
    # No category word anywhere, but the tag's own audience + context words are there.
    assert match(c("Agent memory across tool calls", "our LLM agents push every step onto an event queue"), [agents], TERMS)
    # Audience word missing
    assert not match(c("tool calls are slow", "events land in a queue"), [agents], TERMS)
    # Context word missing
    assert not match(c("Agent memory for my LLM", "how do I make it remember things"), [agents], TERMS)


def test_own_terms_only_one_kind():
    only_audience = Tag("5", "Data teams", "adjacent", "medium", False, ["late data"], [], ALL, audience=["analyst"])
    assert match(c("late data again", "every analyst on my team complains"), [only_audience], TERMS)
    assert not match(c("late data again", "my train was late"), [only_audience], TERMS)


def test_us_group_matches_without_category_terms():
    hits = match(c("Tried Acme Widgets today", "nice"), [mention], TERMS)
    assert hits and hits[0].tag.name == "Mention"


def test_excludes_win():
    assert not match(c("Acme Anvil and Acme Widgets", "cartoon"), [mention], TERMS)


def test_tag_platforms_respected():
    assert match(c("our widget bill doubled", "widgetq worker cluster", platform="reddit"), [cost], TERMS)
    assert not match(c("our widget bill doubled", "widgetq worker cluster", platform="hacker_news"), [cost], TERMS)


def test_traction_rules():
    ok, _ = passes_traction(c("x", score=1, comments=0), None, mentions_us=False)
    assert not ok
    ok, _ = passes_traction(c("x", score=1, comments=3), None, mentions_us=False)
    assert ok                                         # reddit: either upvotes or comments
    ok, _ = passes_traction(c("x", score=0, comments=0), None, mentions_us=True)
    assert ok                                         # mentions of us always pass
    ok, why = passes_traction(c("x", platform="github", extra={"author_association": "MEMBER"}), None, False)
    assert not ok and "maintainer" in why
    ok, _ = passes_traction(c("x", platform="stack_overflow", extra={"unanswered": True}), None, False)
    assert ok


def test_traction_x_and_linkedin():
    # X: 3+ likes or 2+ replies. LinkedIn: 3+ reactions or 2+ comments (likes -> score, replies -> comments).
    for platform in ("x", "linkedin"):
        assert not passes_traction(c("x", platform=platform, score=2, comments=1), None, False)[0]
        assert passes_traction(c("x", platform=platform, score=3, comments=0), None, False)[0]
        assert passes_traction(c("x", platform=platform, score=0, comments=2), None, False)[0]


def test_bots_rejected_even_when_mentioning_us():
    ok, why = passes_traction(c("x", platform="github", author="github-actions[bot]"), None, mentions_us=True)
    assert not ok and "bot" in why
    ok, _ = passes_traction(c("x", platform="github", author="dependabot"), None, mentions_us=False)
    assert not ok
    ok, _ = passes_traction(c("x", platform="reddit", author="robotics_fan", score=5, comments=3), None, False)
    assert ok                                         # "bot" inside a normal name is fine
