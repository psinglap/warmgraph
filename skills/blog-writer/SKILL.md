---
name: blog-writer
description: Use to write, rewrite or review a use-case blog backed by a measured test (one problem from developer-problems, one test repo, one results folder). The only input is the customer profile, plus the use case to write about; the skill finds the problem evidence, results and code location on its own. Produces a draft for approval, never a published post.
---

# 14 · Blog writer

## Purpose
Turn one measured use case into a blog a buyer can trust: the problem in plain statements, how it was measured, the result for each problem, and how to run it yourself. Every number comes from the results files. Feeds the market map's proof chips, why-it-matters and the post-* skills.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): product, part names, naming rules, voice |
| `use case` (per run) | Which problem to write about, e.g. one solved row from developer-problems |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Problem evidence | The problem's row in developer-problems: counts, example issues, reported numbers |
| Results | The test's results folder (summary file + raw samples) in the use-case repo |
| Test settings | The test code and config: machines, limits, rates, repetitions |
| Code location | Where the use case lives now (internal repo, public repo); re-checked before each build |
| Product docs to link | The customer's docs site (sizing guides, SDK reference, cloud console) |
| Open questions | Anything weak, unexplained or run-dependent in the results → engineering review page |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From the profile, set naming (product and part names) and voice.
2. [script] Load the results summary; list every number with its source file. Flag numbers that differ between runs.
3. [judgement] Sort numbers: lead results (answer a problem, hold in every run) · body detail (run-dependent, with the details) · engineering review (weak or unexplained, e.g. a slow restart time).
4. [judgement] Write the problem cards: a bold line naming each issue, one or two sentences on what happens and why it hurts; reported numbers only as support.
5. [judgement] Write 3 title options ("How <product> keeps <issue> …", with the test's scale) and a one-paragraph subtitle: issue volume analysed → what engineers face → how the product kept it under control with 2–3 key numbers. ⛔ pick.
6. [script] Generate the page from the results through the generator (charts, figures, tables). No hand-typed numbers.
7. [judgement] "How we measured": setup diagram, the one change made to defaults and why, how every record is counted, where raw data is, and why any setting differs between sections.
8. [script] Check links: repo links point to where the code lives now; external links open in a new tab.
9. [judgement] Read the rendered page start to finish as a buyer. Check title, subtitle, opening against the Rules.
10. [script] Wrap the page, update the market-map row (Blog/Doc/Code/Preview), keep the engineering review page in step. ⛔ publish.

## Final format (keep it intact)
Layout: a dark masthead with eyebrow, title, subtitle and byline; problem cards with a coloured left rule; a setup diagram; then one numbered section per problem with a chart, three stat tiles and the lead result in bold (see the sketch below). Worked example: write your own in `examples/<customer>.md` (not included).

```
<CUSTOMER> BLOG · <THEME>
<Title: the problem with its volume, and how <product> solves it>            (one plain sentence)
<Subtitle: one paragraph. Issues analysed → what engineers face → how <product> kept it under control (2–3 numbers).>
<byline> · <n> min read · [Draft for review]

The problem: <issue in plain words>
  Short statement of what goes wrong (no story, no reader questions)
  ┃ **Issue 1 named in one bold line.** What happens, why it hurts.
  ┃ **Issue 2 …**   ┃ **Issue 3 …**
  One line: what was run (product parts, released builds).

How we measured
  Setup paragraph · Figure 1 setup diagram (server box | client box | sampler)
  "Three rules kept the tests honest": one change to defaults · every record counted · everything published
  Note on any setting that differs between sections, and that it is not a limit

1. <Test 1 in plain words>   chart (medians, min–max whiskers) · 3 stat tiles · **bold lead result.** explanation
2. <Test 2 …>                chart over time · stat tiles · result · "One thing to plan for" box if any
3. <Test 3 …>
Why <the title's promise> on <product> · Run it yourself (repo link)
[Open the market map] button
```
- One section per problem, same order as the problem cards. Each opens with the result that answers it.
- Charts and tiles show medians with lowest–highest in brackets.

## Rules (general, dated)
Standing: each time the customer corrects a blog, turn it into a general do/don't here the same turn and say which rule was added. One-off fixes stay out.

Title
- Lead with the problem, then say how the product solves it. Don't start with the product name.
- The title is about the problem, named as the exact issue engineers hit. State the issue analysis (e.g. "analysed 800+ reported issues") at the very start, in the title or the first sentence of the subtitle.
- In the title and subtitle, name the product instead of "we" ("How <product> keeps…", "<product> analysed…").
- When citing issue counts, say plainly that they come from other widely used open-source projects' public trackers and Q&A, not the product's own, so no reader thinks they are the product's bugs. Don't name those projects.
- Title pattern (from research blogs such as Profound's and Datadog's engineering blog): the title is a plain "How <product> keeps <the exact issue> in check" line or a question; the analysis size goes in the first subtitle sentence; problem → what was analysed → answer.
- Say the fix in the issue's own words ("from running out of memory", "without memory spikes"), not abstract words like "bounded" or "within budget".
- One plain, readable sentence. No list of other people's incidents, no fragments joined by colons, no clever tagline.
- Don't set other people's reported numbers against ours in the title (e.g. "gigabytes to megabytes"); it is not a fair comparison. Avoid dramatic but vague verbs like "climb".

Subtitle
- The title may carry the test's scale (e.g. "through a <N>-million-record backlog"), not a result.
- Subtitle order: what was analysed (issue volume) → what engineers face → how the product kept it under control, with only the 2–3 key numbers that prove it. Not every number.
- Say exactly what happens, in plain words ("the consumer keeps every unread record in memory until it is killed for running out of memory"). No vague verbs or images ("grow", "pile up", "spike", "blow up") and no loose references ("the same three problems", "that").
- The subtitle is one short paragraph of plain sentences. No bullets or lists.
- Put issue counts in the problem section's opening sentence, in prose, not as stat cards (research-blog style, e.g. Profound): "Engineers have filed <N> GitHub issues and <M> Stack Overflow questions about <problem> in other open-source <category> projects, and discussed them in <K> Hacker News comments. Most of them come down to three situations:" then the problem cards.
- No side stats with the counts ("still open", "% unanswered").
- Describe the test setup in the reader's terms ("on each Google Cloud VM", "from the operating system"), not low-level internals ("from the Linux kernel") that read as a different setup.
- No troubleshooting / error-message table in the blog; it reads as "the product has problems". Put it in the doc and link it with one line.
- Section headings reuse the title's promise in concrete words ("Why memory stays steady and within its limit on <product>"), not loose ones ("Why the numbers stay small").
- No "What we didn't test" section in the blog. Scope limits and next runs go in the doc or the engineering review page.
- The doc keeps a small "Troubleshooting" table (3–4 rows) of messages any user could hit, each with its fix. Leave out ones caused only by the test setup (CI disks, start order); send those to the engineering review page. The doc's links to the blog use the current blog title.
- On the website, use the website's own theme, not the review page's: its post format (e.g. MDX + its figure component), its fonts and colours. Re-render charts as image files in the site's palette (dark site → dark charts), and check them in the local site.
- Don't make a separate doc for a use-case blog. Put what the reader needs (settings, what to plan for) in the blog; general settings belong in the product docs. No links to a doc from the blog or the repo.
- Don't show a number that reads as low volume (e.g. a few dozen threads). Use that source's stronger measure (e.g. the comment count across those threads) or leave it out.
- Full sentences, never a string of bare numbers.
- No line on where or how it was measured ("each test ran three times…") in the subtitle; that goes in "How we measured".
- A chart comparing our results with numbers from public issues: no project names, a factual caption that says where each side comes from (each issue on that team's own setup and workload). No "not like-for-like" disclaimer line. Keep the wording professional; don't editorialise ("where <product>'s numbers sit", "far better").
- "Run it yourself" gives the commands only: no run times ("about 20 minutes") or cloud costs ("$0.20 per test").
- On the website, no stand-alone lists of numbers under a chart. Put the key numbers on the chart as labels, or in the sentence that explains them.

Opening and problem cards
- State the issues plainly ("Clients and servers are sized for normal traffic. Three situations push memory past that size."). Not a story of one incident.
- Never address the reader with questions ("how much should I give my clients?").
- Problem cards: bold line naming the issue, then one or two sentences. Reported numbers only as support ("Reports describe consumers going from 800 MB to 6 GB"), never "A team moved a topic…". Make one team's exact figures general unless we measured them.

Claims and numbers
- Claim only what holds in every run. Nothing in a public post may read against the product: run-to-run differences, product issues, lost or unstored records, weak-looking numbers (e.g. a test client's pace) and "close to the limit" wording go to the engineering review page, not the post. Before publishing, read the post once as a sceptic and list anything that could be quoted against the product.
- Lead each section with the result that answers the problem.
- Weak or unexplained numbers (e.g. an 8-second restart) go to the engineering review page, and off every public page for that use case (blog, doc, map row).
- Every number comes from the results files through the generator, never typed by hand.
- When a test setting differs between sections (e.g. two send rates), say why in "How we measured", and say it is not a throughput limit if it isn't.
- Report only results from the environment the blog names (e.g. the cloud VM runs); drop results and issues from other environments (e.g. CI runners).

- One claim, one number: the subtitle, tiles and body use the same figure for the same thing (not 84 MiB in the subtitle and 83 MiB in a tile).
- Leave out a number whose runs spread widely (e.g. a growth rate of 2–15 MiB/h); describe the state instead ("while sending normally").
- When the test repo has its own charts, keep the blog's own charts (theme, dark mode) and link the matching repo chart from each figure caption. Don't paste a repo chart whose labels carry numbers the blog leaves out.
- Once the test repo PR is merged, the blog links the merged folder (code, charts, agent skill) as well as the results.

Links and content
- Repo links point to where the code lives now; update blog and doc links when the use case moves repos.
- External links open in a new tab.
- The test repo holds code, results and README only: no social post drafts, no internal "next run" notes.
- Never name a competitor or the incumbent in the title, subtitle or anywhere in the piece unless the owner asks. Describe the problem generically ("<category> clients", "reported issues"); don't demean anyone.

Voice
- An experienced technical product marketer: plain, specific, concrete examples, explain why. No filler, no hype.

## Approval gates
- ⛔ Title and subtitle choice.
- ⛔ Publishing the blog live (website, social, any outside channel); pushing to any repo.
- No gate for the internal review page (e.g. the market map): update the blog, doc and preview there directly; that page is where the owner reviews.
- ⛔ Moving a use case to a public repo (engineering review first).
- Website step: use only the branch the owner names for the website's dev/staging site (find it in the profile's publishing-routes); never target the production branch. Build and preview locally first; ⛔ before pushing a branch or opening the PR.

## Outputs
- Blog, doc and code-preview pages generated from the results; updated market-map row
- Engineering review page with the open questions kept out of the blog
- New rules added here; run record in profile-<customer>/runs/14-blog-writer.md

## Next action
- why-it-matters brief for the same use case (shared separately, never inside the blog).
- post-* skills draft social posts from the blog.
- Re-run link check when the repo moves to public.
