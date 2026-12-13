"""Defaults written when a workspace is created, so everything works with zero setup.

Playbook seeds are distilled from the general GTM skills (post-linkedin, post-x, post-reddit, post-hackernews,
post-stackoverflow, post-devto, post-youtube, github-usecase, blog-writer). They are customer-agnostic.
Seeds reach existing workspaces through `sync_seed_rules` (run when the content hub opens): it applies each
seed version once, recorded in company.playbook_changes, so re-running never duplicates rules and rules the team
edited or deleted stay as they are.
"""

from uuid import UUID

from psycopg import AsyncConnection

from .signals.ai import DEFAULT_REPLY_RULES

DEFAULT_SCHEDULES = [
    ("signals_daily", "30 6 * * *"),
    ("stats_daily", "0 6 * * *"),
    ("posting", "0 9,13,17 * * *"),
    ("live_today", "0 18 * * *"),
    ("asset_check", "0 */6 * * *"),
    ("threads_daily", "15 7 * * *"),       # live signals → problem threads
    ("golive_check", "45 */3 * * *"),      # are the topics' blog, doc and code public yet?
]
DEFAULT_TRACTION = [  # platform, min_score, min_comments, min_views, unanswered_only
    ("reddit", 3, 2, 0, False), ("hacker_news", 5, 0, 0, False), ("stack_overflow", 0, 0, 0, True),
    ("youtube", 0, 2, 50, False),
]

SEED_VERSION = "Playbook seeds v2 (from the GTM post skills)"

# (section, platform or None, rule)
GENERAL_RULES: list[tuple[str, str | None, str]] = [
    ("ground", None, "Drafts only until a person says yes for that one post. The body is exactly what gets published; links, alt text and review notes go in the post's fields, never in the text."),
    ("ground", None, "Do only what was asked: one post on one platform means exactly that. On edits, change only what was asked."),
    ("ground", None, "Never post the same text on two platforms or in two communities. A cross-post carries the canonical link to the original."),
    ("facts", None, "Fact sheet first: every sentence, and every word on the image, maps to a claim with a source. Anything that doesn't is cut, not softened."),
    ("facts", None, "Never invent features, numbers, outcomes, or what a video or demo shows. Use a number only when it is sourced and is the point."),
    ("facts", None, "Links come from the problem or use case (Blog, Doc, Code), checked public without signing in; never a private repo or a preview link."),
    ("hook", None, "Describe the problem the way the people who have it would, in plain words. No jargon the reader must decode."),
    ("hook", None, "Cut on sight: industry-wide claims, assumptions about what other teams do or how they work today, competitor claims without a sourced fair comparison, unsourced superlatives, hype words."),
    ("hook", None, "No filler framing (\"the same problem keeps coming up\"); say it directly."),
    ("hook", None, "No personal names for end customers. Don't introduce terms the post hasn't set up; the text and the image use the same words."),
    ("post_elements", None, "One idea per post. Use only the elements that fit: problem, what the product does, proof, labelled links, series line, follow line or a specific question, hashtags."),
    ("post_elements", None, "Labels are full sentences. Show what the product does, not a message sent to a customer; no internal ops language."),
    ("post_elements", None, "End with a clear follow line or a specific question experts can answer, never \"Thoughts?\". A series line names the series and teases the next topic."),
    ("post_elements", None, "Vary the format across a series (steps, arrows, a one-line takeaway, labelled links) so posts don't repeat."),
    ("images", None, "The image matches the hook; when the hook changes, update the image headline to match."),
    ("images", None, "Official logo only (light on dark, dark on light), brand colours, one accent. Render at 2x and look at it: nothing clipped, soft 1 px borders, no dashed borders, no alarm boxes."),
    ("mentions", None, "Tag the real company page and check the tag format your tool needs on the first post. Tag partners or people only if they appear in the source, and only after a yes."),
    ("scheduling", None, "The due date is accountability, not the schedule. A post that links to a blog, doc or code waits until that link is live."),
]

PLATFORM_RULES: dict[str, list[str]] = {
    "linkedin": [
        "Hook in the first ~210 characters (what shows before \"…see more\"): the problem or a real use case, in the words of the people who have it. No links or hashtags in the hook; keep any intro to one line.",
        "Total ideally 1,300–2,000 characters (hard limit 3,000). Cut paragraphs that repeat the bullets.",
        "Body: problem in 2–3 short sentences → a lead-in line that pulls the reader in → 3–5 lines on what the product does, each starting with an icon → labelled links → series line → follow line.",
        "Always offer the \"links in the first comment\" variant with the comment drafted; links in the body can lower reach.",
        "Hashtags go at the end only: ones actually in use for the topic, mixing broad and niche. None in the hook.",
        "Image 1080x1350 portrait, rendered at 2x; a PDF carousel suits five or more steps. Posting as a page through an API needs LinkedIn's page-management approval.",
    ],
    "x": [
        "Post 1 stands alone: the hook plus the image, readable on its own, and no link when reach matters.",
        "A thread is 3–6 posts, one point each, separated by a line with ---. Keep the full story: problem, what the product does and the links, in the same order as the LinkedIn version.",
        "Every post is at most 280 characters; each link counts as 23.",
        "The last post carries the labelled links, the follow line with the plain @handle, and 3–4 hashtags where they fit.",
        "An attached image replaces the link preview card; choose one. Use short labels as link text so schedulers don't print the URL twice.",
        "Replies to live posts: open like a person, reuse their example, explain the why step by step, at most one line on where the product fits and only if true; no link unless asked.",
    ],
    "reddit": [
        "Check the subreddit's self-promotion, flair and format rules before drafting; never post where they forbid it.",
        "Title: factual and specific, no clickbait, no emoji.",
        "Body in this order: disclosure (\"I work at <company> (we build <product>).\") → the value with specifics and how they were measured → the link once, labelled → an honest limit → a question the subreddit can answer from experience.",
        "Post from a named account with history, and stay in the thread for the first two hours.",
        "Replies to live threads carry no link; at most one line on where the product fits, only if true, with disclosure.",
    ],
    "hacker_news": [
        "There is no posting API: a person submits from the prefilled submit link, posts the first comment and answers in their own voice.",
        "Title at most 80 characters, plain and technical. \"Show HN\" only for something people can run now. Link the thing itself (repo, tool, blog), never a landing page.",
        "First comment: disclosure → what it is → why we built it → how it works → limits → one specific feedback ask.",
        "Check it wasn't submitted recently and that the last company submission was at least a week ago. Never ask for upvotes. Submit Tuesday–Thursday, 8–10 am US Eastern, and stay for two hours.",
    ],
    "stack_overflow": [
        "Only a real, matching question; skip it if the product isn't a real answer to what was asked.",
        "Stack Overflow bans AI-generated answers: the draft is a research brief, never text to paste. The person writes, tests and posts the answer by hand.",
        "Answer the question fully without the link first. Name the trade-offs, and say so if another tool fits better. Code states its version and has been run.",
        "No link by default; one further-reading link only when it adds runnable proof, with \"Disclosure: I work at <company>.\"",
        "Where no question exists for a real product task, a self-answered question is allowed.",
    ],
    "devto": [
        "Publish on the company blog first; the dev.to or Hashnode copy sets canonical_url to it, and that URL must be live before anything else.",
        "Hands-on: problem → steps with real code from the repo (version stated) → result → limits → try it. Trim company-blog intro text.",
        "At most 4 tags; related posts go in a series so they link together. Create as published: false and publish only after a yes.",
        "Cover image 1000x420, rendered at 2x, with the official logo.",
    ],
    "youtube": [
        "Title at most 60 characters, stating the outcome the viewer sees.",
        "Description: the first two lines repeat the hook (they show in search) → what this video shows, only this video → chapters → labelled links → series line → hashtags (the first three show above the title).",
        "Chapters come from the transcript with real timestamps: the first at 0:00, at least three, each at least 10 seconds. Every claim cites a timestamp.",
        "Thumbnail 1280x720: at most 5 words, high contrast, the logo icon; check it at small size.",
        "Only public videos count as published; unlisted ones stay pending.",
    ],
    "github": [
        "The repo will be public: no internal links, review notes, error logs, cloud project ids, private IPs, emails, personal names, secrets or competitor names.",
        "One README: what the tests measure, the problems table, results in plain sentences (median of repeated runs), how it measures, how to run it, good to know.",
        "Go-live: publish as one fresh commit, check every link opens without signing in, then switch blog, doc and post links to the public repo (list post drafts first).",
        "Name the folder after the use case and name the product, not its open-source base.",
    ],
    "web": [
        "Blog title: lead with the exact issue engineers hit, then how the product solves it (\"How <product> keeps <issue> in check\"). One plain sentence; don't start with the product name.",
        "Subtitle, one short paragraph of plain sentences: what was analysed (issue volume) → what engineers face → how the product kept it under control, with only the 2–3 key numbers.",
        "Issue counts come from other widely used projects' public trackers and Q&A: say so plainly without naming those projects, in prose in the problem section's first sentence.",
        "Problem cards: a bold line naming each issue, then one or two sentences. State the issues plainly; no single-incident story, no questions to the reader.",
        "Claim only what holds in every run; every number comes from the results files, never typed by hand. Weak or unexplained numbers go to the engineering review page, not the blog.",
        "\"How we measured\" explains the setup, the one change to defaults and why, and how every record is counted. \"Run it yourself\" gives the commands only.",
        "Never name a competitor or the incumbent unless the owner asks. External links open in a new tab. The blog is the canonical source for every cross-post.",
    ],
}

# Earlier seed texts, removed when unchanged (an edited copy no longer matches and is kept).
LEGACY_SEEDS = [
    "Full post. Hook must work in the first ~210 characters. Image in the post. 5-6 hashtags.",
    "Same opening as LinkedIn. Thread posts separated by --- , each ≤ 280 characters (links count as 23). 3-4 hashtags if they fit.",
    "First line 'Title: …'. Disclose that you work at the company. Value first, link second, end with a discussion question. Check the subreddit's self-promotion rules.",
    "Title ≤ 80 characters, plain and technical. Body goes in as the first comment. Never ask for upvotes; at least a week between submissions.",
    "Only as an answer to a real, matching question, useful on its own, with a disclosure line.",
    "Short hands-on article, max 4 tags. Series posts go in a dev.to series.",
    "Open with something short and engaging tied to a real use case. Talk about what the product does.",
    "No broad claims about the industry, no assumptions about what other teams do wrong, no hype words (fastest, only, revolutionary, seamless).",
    "No oddly specific numbers unless they are the point. No personal names for customers. Don't introduce terms the post hasn't set up.",
    "Check the facts first: every claim must match what the product actually does. Any line not backed by a source is cut.",
    "Drafts only until a person says yes. The post body is exactly what gets published; review notes go in Notes.",
]


def seed_rows() -> list[tuple[str, str | None, int, str]]:
    rows: list[tuple[str, str | None, int, str]] = []
    pos: dict[str, int] = {}
    for section, platform, rule in GENERAL_RULES:
        pos[section] = pos.get(section, 0) + 1
        rows.append((section, platform, pos[section], rule))
    for platform, rules in PLATFORM_RULES.items():
        for i, rule in enumerate(rules):
            rows.append(("platform_format", platform, i, rule))
    return rows


async def sync_seed_rules(conn: AsyncConnection, ws: UUID) -> bool:
    """Apply the current playbook seeds once per workspace. Returns True when it changed something."""
    done = await (await conn.execute("select 1 from company.playbook_changes where workspace_id = %s and change_text = %s limit 1",
                                  (ws, SEED_VERSION))).fetchone()
    if done:
        return False
    await conn.execute("""delete from company.playbook_rules where workspace_id = %s and origin = 'seed' and section <> 'replies'
                          and rule = any(%s)""", (ws, LEGACY_SEEDS))
    for section, platform, position, rule in seed_rows():
        await conn.execute("""insert into company.playbook_rules (workspace_id, section, platform, position, rule, origin)
                              select %s, %s, %s, %s, %s, 'seed'
                              where not exists (select 1 from company.playbook_rules where workspace_id = %s and section = %s
                                                and platform is not distinct from %s::core.platform and rule = %s)""",
                           (ws, section, platform, position, rule, ws, section, platform, rule))
    await conn.execute("insert into company.playbook_changes (workspace_id, change_text) values (%s,%s)", (ws, SEED_VERSION))
    return True


async def seed_workspace(conn: AsyncConnection, ws: UUID) -> None:
    for job, cron in DEFAULT_SCHEDULES:
        await conn.execute("insert into ops.schedules (workspace_id, job, cron) values (%s,%s,%s) on conflict do nothing", (ws, job, cron))
    for p, s, c, v, u in DEFAULT_TRACTION:
        await conn.execute("""insert into signals.traction_rules (workspace_id, platform, min_score, min_comments, min_views, unanswered_only)
                              values (%s,%s,%s,%s,%s,%s) on conflict do nothing""", (ws, p, s, c, v, u))
    if not await (await conn.execute("select 1 from company.playbook_rules where workspace_id = %s and section = 'replies' limit 1", (ws,))).fetchone():
        for i, rule in enumerate(DEFAULT_REPLY_RULES):
            await conn.execute("""insert into company.playbook_rules (workspace_id, section, position, rule, origin)
                                  values (%s,'replies',%s,%s,'seed')""", (ws, i, rule))
    await sync_seed_rules(conn, ws)
    await conn.execute("insert into company.profiles (workspace_id) values (%s) on conflict do nothing", (ws,))
