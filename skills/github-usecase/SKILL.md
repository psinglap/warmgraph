---
name: github-usecase
description: Use to build the public proof repo folder for one use case - tests that reproduce the problems users report, run on real cloud VMs (median of 3), a results summary.json and charts, one README, a review PR in the internal use-cases repo, open questions to an engineering review page, and the move to the public use-cases repo at go-live. The only input is the customer profile; the per-run trigger is the problem to prove (a solved or partly solved row from developer-problems). Everything else is found live.
---

# 13 · GitHub use case

## Purpose
Turn a problem the product claims to solve into numbers anyone can rerun. The folder is the single source for the blog (14), doc, preview, why-it-matters brief (15) and posts; every public number on those pages is read from its `summary.json`.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile: product parts (server, SDK, managed backend), own repos and orgs, hosting standard line, naming and voice |
| `problem` (per-run trigger) | One "solved today" or "partly" row from developer-problems (02): the problem name and its example issues |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| The situations to test | The problem's example issues: the 2–4 situations users report most (e.g. backlog, outage, restart), with the numbers they report |
| Product setup to test | The product's own deploy tooling at a pinned commit, its sizing guide, its SDK at a pinned version |
| Workload parameters | The product's own benchmark suite (record size, batch size), so settings are not invented |
| Where to run | A cloud project the customer can create VMs in; a server VM and a separate client VM per test |
| Where code lives | The customer's internal review repo and public use-cases repo (from the profile's orgs) |
| Agent tooling | The product's existing CLI, MCP and agent skills, so the repo points to them instead of duplicating them |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From the problem's issues, write one test per situation with a plain pass condition (e.g. "every record read once", "no confirmed record missing").
2. [judgement] Explain the setup and how it will be simulated to the customer before building. ⛔
3. [script] Write the tests, a per-second sampler (memory/CPU from `/proc` and cgroup), sequence numbers on every record (missing/duplicates), and merge/summarize/charts scripts.
4. [script] One command from a laptop: create a server VM and a client VM per test, run all tests at once, collect evidence, delete every VM it created on finish or failure. Print the cost.
5. [script] Quick trial at reduced scale, then 3 full repetitions. Pin and record server image digest, version, stack commit, SDK version, CPU, memory limits.
6. [script] Build `results/<profile>/summary.json` (per repetition + combined median/min/max), the results README and charts. Every public number is the median of 3, with min–max in the full tables.
7. [judgement] Sort findings: results that answer the problem go in the README; anything weak, unexplained or a product bug goes to the engineering review page, not the repo or blog.
8. [judgement] Write one README (layout below). Name the folder after the use case.
9. [script] Open one PR in the internal review repo from a fork; README status note says it moves to the public repo once approved and that blog/doc links change then. ⛔
10. [script] Share the PR with engineering; post the why-it-matters brief as a PR comment image plus sources only at go-live (15). ⛔
11. [script] At go-live: move the folder to the public use-cases repo, update repo links in blog and doc, keep the README free of internal notes. ⛔

## Final format (keep it intact)
Repo layout: `format/repo-layout.txt`. Results data shape: `format/results-shape.json`. Chart style: a line chart with a bold title and one-line subtitle, one thin line per repetition with the median line bold, the test event (e.g. an outage) as a light neutral band with a label, and a footer naming server, SDK version and VM type. Worked example: write your own in `examples/<customer>.md` (not included).

```
# <Use case name>
> Blog: [<title>](link) · Doc: [<title>](link)
> Status: in internal review. Once approved, this folder moves to the public <org> use-cases repo.
  After the move, change the GitHub repo links in the blog and doc above.
<2–3 lines: what the tests measure, where (cloud VMs, N repetitions), "also runs on <managed service>">
## The problems     | Test | The problem it answers | What runs | Pass condition |
## Results (<cloud>, median of 3)   | Test | Result (one plain sentence each) |
   link to full tables with lowest/highest · one chart per test
## How it measures   Where (server VM | client VM table) · Server · Clients · Numbers · Correctness
## Run it            one command on <cloud> (+ quick trial, one test, other zone, cost)
                     on <managed service> (tier needed) · with a coding agent (skill + AGENTS.md)
## Good to know      2–3 notes that prevent a wrong reading (e.g. test client pace ≠ throughput)
## Files             | File | Purpose |
Built by the <company> team.
```
- Charts: one line per repetition, the median bold; events (outage, restart) as a neutral-colour band, never grey or red; footer with server, SDK version, VM type.

## Rules (general, dated)
- Report one environment: real cloud VMs with a separate client VM. Don't publish or keep results from shared CI runners next to them.
- Engineering issues and errors go to the engineering review page, never into the repo, README or blog; report only issues from the environment being published.
- The repo will be public: no error logs, internal notes, review asks or social post drafts in it. Blog and doc pages may stay linked.
- Mark test events with a neutral colour so they don't read as failures.
- Say the tests can also run on the managed service with a link (and the tier needed); don't write "a managed run is next".
- Name the folder after the use case, not the internal problem id.
- One PR with one README, not several files of notes.
- README status note: moves to the public repo once approved; blog and doc repo links change then.
- Once the PR is under review, change it only when the customer asks; queue fixes, don't push them.
- Name the product, not its open-source base, in the README and results.
- Go-live checklist: (1) scan the folder for internal links (review pages, internal repo), cloud project ids, private IPs, emails, personal names, secrets and competitor names; (2) remove the README status note and any links to private review pages (add website links once the blog is live there); (3) publish as one fresh commit, so internal history stays private, authored with the GitHub noreply address; (4) check every public link opens without signing in; (5) switch blog, doc, map and post links to the public repo; list post drafts first and change them only after the owner's OK.
- Point to the product's existing CLI/agent skills for setup; propose missing one-step setup tools as private feature requests, not public PRs.
- The why-it-matters brief is shared separately (report, Slack, PR comment at go-live), never in the README.
- Every number in the blog, doc, preview and brief is generated from `summary.json`, never typed by hand.

## Approval gates
- ⛔ The test plan and how each situation is simulated, before building.
- ⛔ Creating cloud VMs that may bill, and any paid tier.
- ⛔ Opening or updating the PR, posting comments, filing feature requests.
- ⛔ Moving to the public repo (engineering review first).

## Outputs
- The use-case folder (tests, runner, results with `summary.json`, charts, raw evidence per repetition, one README, AGENTS.md, agent skill)
- A PR in the internal repo; engineering review page entries; feature requests if setup is too long
- Run record in profile-<customer>/runs/13-github-usecase.md

## Next action
- `summary.json` → blog-writer (14) page generator (blog, doc, preview) and the developer-problems proof line.
- Results + issue volume → why-it-matters (15) brief; at go-live, the PR comment.
- Go-live → post-* skills, and the report's proof chips point to the public repo.
