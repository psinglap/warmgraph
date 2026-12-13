"""Phrase matching and the rule half of the quality gate (no model needed).

Matching follows the routine: a tag matches when one of its phrases appears word for word and none of its
exclude terms appear. Then, unless the tag is in the "us" group:
- a tag with its own context terms (adjacent markets) also needs one of its audience words (if it has any) and
  one of its context words (if it has any) in the text; the workspace category words do not apply to it;
- every other tag needs a "strong" category word in the phrase or the text, plus one of the workspace's context
  words in the text (no context words configured = that check passes; there is no hidden default list).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from .adapters import Candidate


def _words_rx(words: list[str], plural_ok: bool = False) -> re.Pattern | None:
    """Whole-word match; with plural_ok the word may continue ("agent" also finds "agents")."""
    words = [w.strip().lower() for w in words if w and w.strip()]
    if not words:
        return None
    end = "" if plural_ok else r"\b"
    return re.compile("|".join(r"\b" + re.escape(w) + end for w in words), re.I)


@dataclass
class Tag:
    id: str
    name: str
    group: str
    priority: str
    honest_only: bool
    phrases: list[str]
    excludes: list[str]
    platforms: set[str]
    asset_url: str | None = None
    audience: list[str] = field(default_factory=list)   # the tag's own words: who is talking (adjacent markets)
    context: list[str] = field(default_factory=list)    # the tag's own words: what they are talking about

    @property
    def own_terms(self) -> bool:
        return bool([w for w in self.audience + self.context if w.strip()])


@dataclass
class Match:
    tag: Tag
    phrase: str


@dataclass
class Terms:
    strong: list[str] = field(default_factory=list)
    context: list[str] = field(default_factory=list)

    def compile(self) -> tuple[re.Pattern | None, re.Pattern | None]:
        return _words_rx(self.strong), _words_rx(self.context)


def _own_terms_ok(t: Tag, text: str) -> bool:
    aud, ctx = _words_rx(t.audience, plural_ok=True), _words_rx(t.context, plural_ok=True)
    return (aud is None or bool(aud.search(text))) and (ctx is None or bool(ctx.search(text)))


def match(c: Candidate, tags: list[Tag], terms: Terms) -> list[Match]:
    text = f"{c.title}\n{c.text}".lower()
    strong_rx, context_rx = terms.compile()
    strong_in_text = bool(strong_rx and strong_rx.search(text))
    on_context = context_rx is None or bool(context_rx.search(text))   # none configured: passes
    hits: list[Match] = []
    for t in tags:
        if c.platform not in t.platforms and c.platform not in ("rss",):
            continue
        if any(x and x in text for x in t.excludes):
            continue
        for ph in t.phrases:
            p = ph.lower().strip().strip('"').lstrip("@")
            if len(p) < 3 or p not in text:
                continue
            if t.group == "us":
                ok = True
            elif t.own_terms:                          # adjacent markets: the tag's own audience + context words
                ok = _own_terms_ok(t, text)
            else:                                      # workspace rule: category word + context word
                strong_in_phrase = bool(strong_rx and strong_rx.search(p))
                category_ok = (strong_in_phrase or strong_in_text) if strong_rx else True
                ok = on_context and category_ok
            if ok:
                hits.append(Match(t, ph))
                break
    return hits


# Default traction thresholds (the routine's quality gate). Workspaces can override in signals.traction_rules.
DEFAULT_TRACTION = {
    "reddit": {"min_score": 3, "min_comments": 2, "either": True},
    "hacker_news": {"min_score": 5},
    "stack_overflow": {"unanswered_only": True},
    "youtube": {"min_views": 50, "min_comments": 2, "either": True},
    # The browser extension sends X likes / LinkedIn reactions as `likes` (-> score) and replies/comments as `replies`.
    "x": {"min_score": 3, "min_comments": 2, "either": True},
    "linkedin": {"min_score": 3, "min_comments": 2, "either": True},
}


BOT_RE = re.compile(r"\[bot\]$|(^|[-_])bot$|^dependabot|^renovate|^github-actions", re.I)


def passes_traction(c: Candidate, rule: dict | None, mentions_us: bool) -> tuple[bool, str]:
    if c.author and BOT_RE.search(c.author.strip()):
        return False, "posted by a bot"
    if mentions_us:
        return True, ""
    if c.platform == "github" and c.extra.get("author_association") in ("OWNER", "MEMBER", "COLLABORATOR"):
        return False, "maintainer's own issue"
    r = rule or DEFAULT_TRACTION.get(c.platform)
    if not r:
        return True, ""
    if r.get("unanswered_only") and not c.extra.get("unanswered", False):
        return False, "already answered"
    if c.platform == "hacker_news" and c.extra.get("is_comment"):
        return True, ""                                # substantive comments are judged by the model
    checks = []
    if r.get("min_score"):
        checks.append(c.score is None or c.score >= r["min_score"])
    if r.get("min_comments"):
        checks.append(c.comments is None or c.comments >= r["min_comments"])
    if r.get("min_views"):
        checks.append(c.views is None or not c.extra.get("stats_known", True) or c.views >= r["min_views"])
    if not checks:
        return True, ""
    ok = any(checks) if r.get("either") else all(checks)
    return ok, "" if ok else "not enough traction yet"
