# Playbook: how Claude works with posts

The single source of rules for drafting, editing and scheduling posts and replies. Every Claude session
(routine, laptop job or a teammate's chat) reads this before touching the **Channel Posts** or **Live signals**
boards. People edit the rules; Claude follows them. When a rule changes, add a line to the change log at the end.

Put a copy of this page in your Notion workspace (the template already has one) and point the routines at it
with `{{NOTION_PLAYBOOK_PAGE}}`. Replace `{{COMPANY}}` / `{{PRODUCT}}` with your names.

These are guidelines learned from running the system every day. Examples are for reference, not fixed templates.

---

## 1. Ground rules

- **Drafts only, until a yes.** Never schedule, publish or post without an explicit yes for that specific post.
- **Do only what was asked.** Asked for one post on LinkedIn and X? Do exactly that. When unsure about scope, ask.
- **Stop immediately when asked to stop**, and report exactly what state things were left in.
- **Card body = exactly what gets published.** Review notes go in **Notes**, never in the body.
- **Re-fetch a card before editing it.** Status, Publish date and Publish method may have changed.
- **Fixing a post: change only what was flagged.** Format variety is for new posts only.

## 2. Before writing anything

- **Check the facts first.** Read the source (blog, README, video, benchmark) before drafting. Never invent features,
  numbers or outcomes.
- **Make a fact sheet.** List each claim you may make and where it comes from. Any line not on the sheet is cut.
- **Check numbers against the original source** (the benchmark repo, not only the blog) and show the strongest true
  figure with its metric.
- **Never repeat a post.** Check the live accounts as well as Notion. Reposts and shares count as posted.
- **Use the right words for the tech**, as your docs use them.

## 3. What every post does

Every post explains three things: **the problem** (who hits it and what goes wrong), **how {{PRODUCT}} solves it**,
and **the impact** (what the reader gains). Not a feature list.

1. One job per post: announce, prove, teach one idea, tell a story or invite.
2. Short is the default: 30–70 words before the links on LinkedIn and X. Longer (80–120 words) only for big
   launches, at most once a week. More belongs in a blog, carousel or thread.
3. Lead with the problem or the news in plain words. No warm-up lines.
4. One concrete example beats a list.
5. Describe features by what happens ("if a supplier replies too late, the trip goes ahead without it"), not by
   their internal names. Internal feature names belong in docs, dev.to and video titles.
6. Say it positively: what the reader gets, not what they avoid.
7. Numbers as before → after with the metric, only when measured and the point of the post. No made-up example
   numbers.
8. Don't overclaim: say what the product provides and what the developer still writes.
9. Link lines invite: "Try it yourself →", "Learn more →", not just "Code →".

**Openers that work:** "You can now…", "New:", "Introducing…", "[thing] is now available", or the problem in
12 words or fewer. Talk to the reader as "you".

**Formats (rotate; never the same twice in a row)**

| Format | When | Shape |
| --- | --- | --- |
| A. Short launch | New feature, demo, integration | "Introducing / [thing] is now available" + what it does for you + Learn more → |
| B. "new:" + example | Small feature | "new: [feature]" + one input → result example + docs link |
| C. Arrow list | Release with several parts | One line of context + up to 3 "→" lines (8 words or fewer each) + link |
| D. Engineering insight | Architecture, performance | One sharp idea + why + blog link |
| E. Proof with numbers | Benchmarks, results | Result first, 2–3 before → after lines, why it matters, link |
| F. Customer / founder story | Interviews, case studies | Quote hook + situation + before/after + their advice |
| G. Milestone | Stars, downloads, releases | One number + one line of context |
| H. Light | Between launches | One on-brand line about developer life, no link, no pitch (max once a week) |
| I. Event | Meetups, talks | What, who, when, where + Register → |
| K. Artifact | Anytime | A real screenshot of a log, code or demo + 1–2 sentences |
| L. Build story | Anytime | One dated moment from building, what broke, facts only |

**Links, emojis, hashtags:** 1–2 labelled links. 0–2 emojis. 0–3 hashtags at the end. No "follow us for more".

**Images:** one idea per image, headline of 8 words or fewer, then a visual (launch card, before/after chart,
simple diagram, one big number). Official logo and brand colours only; never redraw the logo. No paragraphs in
images. The image must make sense to someone who hasn't read the post. In Notion, the image must be an image block
in the page body (scheduler tools ignore the Media property).

**Cut AI patterns on every platform**

- Words: leverage, harness, unlock, delve, foster, streamline, seamless, robust, empower, best-in-class,
  cutting-edge, "excited / thrilled to announce", "It's worth noting", "At the end of the day".
- Patterns: dramatic fragments ("No errors. No warnings."), slogan lines, three-beat reveals ("Not X. Not Y. It
  was Z."), "That's it.", "Here's the thing:", "The result?", "it's not X, it's Y". At most one em dash per post.
- Most sentences under 20 words. Show the word count (LinkedIn) and character count per tweet (X) beside drafts.

**Checklist before posting:** Which format, and is it different from the last post? Does the first line make
sense to an outsider? Problem, solution and impact all there? Every number checked? Anything that can be cut?
Topic not already posted?

## 4. Platform formats

| Platform | Format |
| --- | --- |
| LinkedIn | Short post (section 3). Hook works in the first ~210 characters. Two links at most ("Watch →", "Try it →"). To tag a company page, link its name to its LinkedIn URL; never guess the URL. |
| X | One tweet by default, no link in it; links go in tweet 2 ("Details 👇"). A thread only for three or more separate points, posts separated by `---` in the card body, each ≤ 280 characters (links count as 23). On X cards make link text a short label, never the URL itself. |
| Reddit | **A genuine question, never an announcement.** Title = the question. Body 60–110 words: the problem, one or two lines on what we tried (as "we", no product names), what we honestly don't know, then the question. No product name, no links. Check each subreddit's self-promotion rules. One post a day at most; same subreddit at most once a week. About 90% of the account's activity should be helpful comments on other people's threads. |
| Hacker News | "Ask HN:" text post, title under 80 characters, body 2–4 plain sentences, no links or product names. Or a plain link submission (no "Show HN") whose title names the problem; the first comment opens with the problem and why it matters and ends with every related link. One HN post a day, Tuesday–Thursday is best. Never ask for upvotes. Whoever posts answers comments for the first 2–3 hours. |
| Stack Overflow | Answer real, open questions only. The fix for their problem first, in their stack, working code. Disclose affiliation in the answer if your product is genuinely the answer; otherwise don't mention it. Repos in plain text, never localhost. New accounts get answer-banned quickly for promotion: when in doubt, leave the product out. |
| dev.to / Hashnode | A full article (1000–2500 words), not a note. If your own blog post exists, cross-post the whole thing 1–2 days later with `canonical_url` set to it. Opening states the problem or conclusion, headings carry information, a language on every code block, max 4 tags. Render diagrams to PNG (dev.to doesn't show SVG). Make a custom cover, never the og-image. |
| YouTube | Title names the problem, description has every related link, chapters for anything over 3 minutes. |

## 5. Scheduling and publishing

| Platform | How |
| --- | --- |
| LinkedIn page, X, YouTube | A scheduler tool that reads Notion (or the Posting routine where an API is available) |
| Reddit, dev.to / Hashnode | The Posting routine publishes cards set to **Ready to go live** whose Go-live gate starts with ✅ |
| Hacker News, Stack Overflow | By hand with the card's **Post now** link, then paste the Live URL back |

1. Before scheduling: image block in the body, Social account set, X thread split with `---`.
2. Set **Status** = Scheduled and **Publish date** (at least 5 minutes ahead).
3. After it goes live: copy the post URL to **Live URL**. Posted by hand? Set Status = Published, Live URL and
   Publish date right away; nothing updates Notion automatically.

## 6. Replies to live signals

Applies to every **Draft reply** on the Live signals board and every **Draft comment** on Problem threads.

1. **Read the whole post first**, including code, numbers and replies, and answer *their* situation in their terms.
2. **Open like a person:** acknowledge the problem or offer a small reframe that makes it solvable. Vary openers.
3. **Explain step by step with one concrete example:** what to do, why it works, what happens when things fail.
4. **Where {{COMPANY}} fits:** at most one natural closing line that you use the same pattern. Only state what the
   product actually does. Leave it out on Honest-only tags or when it would feel forced. No links on Reddit or
   Stack Overflow.
5. **Format follows the post and the platform.** A short question gets a short answer. On X a short thread is fine.
6. **No hype, no pitch, no claims about the industry.** Every sentence must help the person asking.

**What a good reply looks like** (question: at-least-once delivery with several workers updating a database):

- Too thin: "Assume duplicates and reordering. Key by record and carry a version on each message."
- Good, as an X thread:
  1. Small reframe that makes it solvable: you rarely need the whole system ordered, just each record. If A, B
     and C all touch order #42, they need to apply in that order. Different orders can run in parallel.
  2. So route every message for a record to the same partition (key = record id). One worker owns that
     partition, so A, B, C for #42 apply one after another. If that worker crashes, another picks it up from the
     last commit and may replay B.
  3. That replay is why the write carries a version: `UPDATE ... WHERE version < :msg_version`. A replayed or late
     message becomes a no-op. We use the same pattern at {{COMPANY}}.

## 7. Giving a person posts to work on

- Never paste a stored draft as it is. Check it against the current rules first, then show the updated version,
  ready to paste, with one line on what changed (or "no changes needed").
- Update the Notion card only after the person says yes.

## 8. Learning from feedback

When a post is corrected, add the rule here (with the bad and the good example) and a line to the change log.

---

**Change log**

- v1: initial public version.
