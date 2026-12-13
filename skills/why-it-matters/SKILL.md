---
name: why-it-matters
description: Use to make or update a one-page "why it matters" brief for a measured use case (how often the problem comes up, what we measured, how it compares), or the team/PR message that shares it. The only input is the customer profile, plus the use case; the skill finds issue counts, examples, results and comparison numbers on its own. Drafts only.
---

# 15 · Why it matters

## Purpose
Give the team, reviewers and prospects the reason for a use case in one scannable page, without opening the whole market map or the blog: how often the problem comes up in public, what we measured, and how the product compares. Shared separately: map link first, PR comment at go-live.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): product, naming, own benchmarks |
| `use case` (per run) | Which measured use case to brief (one that already has results and a blog) |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Issue volume | The problem's counts from developer-problems (GitHub issues, open count, SO questions, unanswered share) |
| Example issues | 2 per sub-problem, with repo#, date, engagement; opened and read by hand |
| What we measured | The use-case test's results summary (the same source the blog uses) |
| Comparison numbers | (a) the customer's own team benchmark against competitors, same machines; (b) real numbers people report in public issues and benchmarks for the incumbent |
| Hardware for each source | From each benchmark's setup and each issue's description |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Pull the problem's counts and candidate example issues; keep links and dates.
2. [judgement] Pick 2 examples per sub-problem that show the pattern; read each.
3. [script] Load the use-case results; take medians and ranges, separate results kept separate.
4. [script] Find comparison numbers: own team benchmark (same machines) and real reported numbers from issues. No default config limits.
5. [judgement] Label every comparison with its source; note once, beside the comparison, where hardware differs.
6. [script] Build the brief page (three sections + one chart, log scale if ranges are wide) and render a PNG.
7. [judgement] Check the page against the Rules; cut anything repeated by the chart.
8. [script] Add a "Why it matters" link in the use case's market-map links row; bundle the page in the map. ⛔ publish.
9. [judgement] Draft the short team message (map link first). ⛔ send.
10. [script] At go-live / PR review: draft a PR comment with the PNG and a sources list. ⛔ post.

## Final format (keep it intact)
Layout: a single light page with an eyebrow, title and intro, then three blocks: a row of count tiles with example-issue cards under them, a row of measured-result tiles, and a log-scale dot plot comparing the product with others (see the sketch below). Worked example: write your own in `examples/<customer>.md` (not included).

```
USE CASE · <USE CASE NAME>
Why <problem in plain words> matters
<One or two sentences: the problem, and that we measured the product on it.>

How often it comes up
┌ <N> GitHub issues ┐ ┌ <second source> ┐ ┌ <N> SO questions ┐   big number + one line each
┌ Sub-problem 1     ┐ ┌ Sub-problem 2   ┐ ┌ Sub-problem 3    ┐   2 linked example issues each
                                                                  (title · repo#n · date)
Examples of the pattern, not the only reason. Source + month of the counts.

What we measured on <product>
┌ <TEST 1>  big number ┐ ┌ <TEST 2> ┐ ┌ <TEST 3> ┐   one line of meaning each
<where, machine size, repetitions, medians>  (one line)

How <product> compares
  legend: <product> · <incumbent> · <competitor> · ● measured · ○ from GitHub issues
  ROWS GROUP 1 · <own team benchmark, same machines for all>
  ROWS GROUP 2 · <OUR <test id> TEST · product measured, incumbent from GitHub issues>
  dot plot, log scale, value labels on each dot
  caption: sources per group, and the one hardware note
```
- The PNG is the shareable snapshot; the page itself is the live version linked from the map.
- PR comment shape: one heading, one line saying where the live version is, the image, then "Sources" (our results files at a commit, the team benchmark folder, each issue link).
- Don't add a second-source tracker count tile, a vendor-style label in the intro ("<incumbent>-style") or a "make no claim" line (see Rules).

## Rules (general, dated)
Standing: each time the customer corrects a brief or its message, turn it into a general do/don't here the same turn and say which rule was added.

Layout
- Short and scannable, in this order: issue volume with example links → what we measured → how it compares.
- If a chart shows the data, no table repeating it.
- Don't open with a hardware note. Say once, beside the comparison, when hardware differs.
- Example issues are examples, never the sole reason; the reason is the volume.

Sources and numbers
- Label every comparison with its source ("from GitHub issues", "our team's benchmark, same machines"), not "reported by users".
- Compare against real reported numbers, never against default config limits.
- Mark every number from our own use-case test with its source (e.g. the PR number), so it isn't confused with the team benchmark.
- Keep separate results exact and separate ("<X> MiB after a graceful restart, <Y> MiB after a crash", not "<X> MiB through a crash").
- Never attribute a benchmark to a person ("X's runs"); call it our team's benchmark.
- Don't write what a test "doesn't claim" or "makes no claim" about. State only what was measured.
- Frame the problem by category, not by one vendor; name the incumbent only in a direct comparison.

Sharing
- Shared separately (map, team chat, PR comment), never inside the use case's README or blog.
- Every new use case gets one. Order: (1) brief page first, linked as "Why it matters" in the map's links row; (2) at go-live, the PR comment with image + sources. The map keeps linking the live brief; the PR comment is a snapshot.
- Team message: short, map link first, specific issue links as examples, no whole-map dump.

## Approval gates
- ⛔ Publishing the brief or the map change.
- ⛔ Sending the team message; posting the PR comment.

## Outputs
- Brief page (HTML) + PNG snapshot; "Why it matters" link in the map
- Draft team message; draft PR comment (image + sources)
- Run record in profile-<customer>/runs/15-why-it-matters.md

## Next action
- Post the PR comment at go-live; refresh the brief if results or counts change.
- post-* skills can reuse the comparison chart.
