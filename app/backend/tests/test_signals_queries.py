from warmgraph.signals.engine import browser_queries, platform_topics
from warmgraph.signals.matching import Tag

ALL = {"reddit", "stack_overflow", "devto", "x", "linkedin"}
pain = Tag("1", "Queue backlog", "pain", "high", False, ["queue backlog", "stuck jobs"], [], ALL)
adj = Tag("2", "AI agents", "adjacent", "medium", False, ["agent memory", "tool calls"], [], ALL,
          audience=["LLM", "AI agent"], context=["Event Driven"])
x_only = Tag("3", "Releases", "moment", "low", False, ["widgetq 2.0"], [], {"x"})


def test_browser_queries_cover_every_group():
    x = browser_queries("x", [pain, adj, x_only])
    flat = [p for chunk in x for p in chunk]
    assert {"queue backlog", "agent memory", "tool calls", "widgetq 2.0"} <= set(flat)
    # each group gets its own searches
    assert ["agent memory", "tool calls"] in x
    li = [p for chunk in browser_queries("linkedin", [pain, adj, x_only]) for p in chunk]
    assert "widgetq 2.0" not in li and "agent memory" in li


def test_browser_queries_chunked():
    many = Tag("4", "Many", "pain", "high", False, [f"phrase {i}" for i in range(14)], [], {"x"})
    chunks = browser_queries("x", [many])
    assert [len(ch) for ch in chunks] == [6, 6, 2]


def test_fixed_topics_get_adjacent_group_words():
    so = platform_topics("stack_overflow", ["widgetq"], [pain, adj])
    assert so[0] == "widgetq" and {"llm", "ai-agent", "event-driven"} <= set(so)
    dev = platform_topics("devto", ["widgetq"], [pain, adj])
    assert {"llm", "aiagent", "eventdriven"} <= set(dev)
    # tags without their own words add nothing; untick the platform and the words go too
    assert platform_topics("devto", ["widgetq"], [pain]) == ["widgetq"]
    adj_x = Tag("5", "AI agents", "adjacent", "medium", False, ["agent memory"], [], {"x"}, audience=["llm"])
    assert platform_topics("devto", [], [adj_x]) == []
