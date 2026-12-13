---
name: developer-problems
description: Use to build or refresh the "problems" section of a market map for any product - the recurring problems users of the category report in public, how often each comes up, real example issues, how well the product answers each, and the proof row. The only input is the customer profile; the skill finds repos, Q&A tags, themes and everything else live from the internet.
---

# 02 · Developer problems

## Purpose
Show, from public evidence, what users of the category struggle with, how often, and how the product answers each problem, with proof a buyer can open. Feeds use-case solutions (05), why-it-matters, blogs and posts.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: what the product is, its category, what it does well, naming and voice |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Incumbent and alternatives | From the profile's category: vendor sites, comparison pages, "X vs Y" searches |
| Repos to mine | GitHub search for the incumbent's clients, operators and competitor repos, ranked by stars and issue activity |
| Issue tracker | The incumbent's own public tracker, if any (e.g. JIRA) |
| Q&A tags | Stack Overflow tags used for the incumbent and the category |
| Problem themes | Seeded from competitor docs, comparison pages and battlecards, then grouped from the issue titles and labels |
| Fit per problem | From the product's docs, code and benchmarks in the profile |
| Section title | Written in the product's voice from the profile |

Sources: GitHub REST/Search API, the tracker's API, Stack Exchange API, HN Algolia, Reddit, dev.to, Lobsters, open Discord/Slack archives. For SaaS products: review-site "dislikes", community and support forums, app reviews. Record which sources blocked access.

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From the profile, name the incumbent, alternatives and category keywords.
2. [script] Find the repos, tracker and Q&A tags; keep the list with why each was picked.
3. [script] Pull issues and questions; save raw JSON/CSV in the project (never /tmp) with the pull date. Drop pull requests and bot or CI authors.
4. [script] Match titles and labels to candidate themes, broad pass then strict pass.
5. [judgement] Merge to about 10–12 recurring problems, named the way users say them.
6. [script] Per problem: count per source, open count, engagement, trend by year, unanswered share on Q&A, most-affected languages.
7. [judgement] Pick 4–5 example issues per problem; read each by hand; keep link, date and short title.
8. [judgement] Rate fit (solved today / partly / not a fit) with a one-line reason. Never round "partly" up.
9. [script] Link issue authors to companies (profile company field) for target-companies and active-people.
10. [judgement] For each solved or partly solved problem, write the answer, the proof line (what was measured, or "hold until numbers exist") and the action.
11. Add proof chips as each asset exists (blog-writer, why-it-matters, github-usecase, post-* skills).
12. [script] Write the data into the map, rebuild, publish after approval, check the published page.

## Final format (keep it intact)
Layout: eyebrow, headline and one-paragraph intro, a small legend, then one expandable card per problem with two count bars (GitHub, Stack Overflow), a fit badge and the answer with a proof toggle (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
02 · <EYEBROW: what engineers share in public today, and how <product> helps>
<Headline: What engineers struggle with, and how <product> answers each>
<N> recurring problems from <total> issues across <R> repos, <tracker> and <Q&A>,
with the <product> proof for each … ready to review. All the code is in <one repo ↗>.

GH <legend>   SO ■ <legend>
┌──────────────┬─────────────────────┬──────────────┬─────────────────────────────────────┬──┐
│ PROBLEM      │ HOW OFTEN IT HURTS  │ <PRODUCT>    │ <PRODUCT>'S ANSWER · (PROOF TO      │ i│
│              │                     │ TODAY        │ REVIEW)                             │  │
├──────────────┼─────────────────────┼──────────────┼─────────────────────────────────────┼──┤
│ <Problem>    │ GH ▬▬▬───── <n>     │ SOLVED TODAY │ **Answer in one bold sentence.**    │ ▸│
│              │ SO ▬─────── <n>     │              │ (PROOF INSIDE ▾) proof line…        │  │
└──────────────┴─────────────────────┴──────────────┴─────────────────────────────────────┴──┘
… one card per problem, ordered: solved today → partly → not a fit
▸ expands: example issues (title · link · date · reactions/comments), trend, action,
  chips: Blog · Doc · Code · Preview · Why it matters · Posts
Sources: <APIs>, pulled <dates>.
```
- Bars: GH bar coloured by fit; SO bar in one fixed colour. Counts printed beside each bar; "n/a" when a source has none.
- Fit badge: green "SOLVED TODAY", blue "PARTLY", grey "NOT A FIT".
- One "i" note by the header explains each chip, once.

## Rules (general, dated)
- The only input is the customer profile; find repos, tags, themes, fit and titles live.
- Every count and example has a source and a pull date. Never invent an issue, number or quote.
- Counts come from keyword matching, so they are floors. Keep that in the method notes, not in the visible section.
- Don't tell the reader how to read the chart ("bar length is how often it hurts").
- Don't suggest actions ("write a blog"). Make the proof and link it.
- Call proof drafts "ready to review", not "ready to publish".
- Every proof link is clickable and opens in a new tab. All proof code sits in one public repo, one folder per problem.
- Don't show issues per year as a headline number.
- Example issues are examples, never the only reason; the reason is the volume.
- Keep weak or unexplained numbers out of every public row.
- Keep the layout above; don't add tables or explanations that repeat it.

## Approval gates
- ⛔ The final problem list and fit ratings, before building proof.
- ⛔ Publishing the map.
- ⛔ Any post or answer: drafts only; a person posts them.

## Outputs
- `raw/pain/*`, `pain.json` (problems, counts, examples, fit), `author_companies.json`, method notes listing the repos, tags and themes found
- The published problems section (map version)
- A run record in profile-<customer>/runs/02-developer-problems.md

## Next action
- Solved or partly solved problems → github-usecase, blog-writer, why-it-matters, post-*.
- Author → company links → target-companies and active-people.
- New issues on these themes → problem-signals.
