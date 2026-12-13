---
name: trial-kit
description: Use to build the runnable trial kit for one target account - a small kit for that account's one lane, a one-paste setup, CI on the real product (2–3 green runs on the final code), a kit page (write-up + Copy setup / Download / Open on GitHub), and a folder in one shared kits repo with nightly CI. The only input is the customer profile; the per-run trigger is the account name (same lane as one-slide-pitch). Everything else is found live.
---

# 12 · Trial kit

## Purpose
Let an engineer at the account measure the pitch themselves in 15 minutes, on a laptop, beside their current stack. The kit page is where the slide's CTA lands; the repo folder is what gets shared. Numbers in every piece of copy come from the kit's own CI runs.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile: product, SDKs/clients, how to run it locally, what it does well, standard lines (hosting, what it lacks) |
| `account` (per-run trigger) | The account name; the lane, sources and business metric come from that account's `RESEARCH.md` (one-slide-pitch, 11) |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Product version and client API | The product's current release, SDK docs and type stubs; every call checked against them |
| Closest proven kit | Other kits in the shared kits repo that passed CI with the same lane shape (fan-out, lag, replay, per-key state) |
| Realistic scale defaults | The account's published numbers (stores, users, events/s, peaks) from `RESEARCH.md` |
| The bridge source | The account's current system (e.g. a hosted queue or log) from its sources; read-only shadow from it |
| CI numbers | From the kit's own green runs on the shared runner |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [judgement] From `RESEARCH.md`, fix the lane, the entities and keys, the latency or freshness budget, and the business metric (e.g. "shown but already gone %").
2. [script] Copy the closest CI-proven kit's mechanics; [judgement] personalize everything: names, topics, entities, scale defaults, metric, bridge source, README. No other account's identifiers.
3. [script] Keep the kit small: shared config, a source-of-truth producer, the reader/service, a load or isolation script, a read-only bridge from their current stack, `bench/PLAN.md`, README, compose file, requirements.
4. [script] Each reader prints a line every second: rate, p50/p99/p99.9 against the budget, PASS/FAIL, and the business metric.
5. [script] `ci.sh`: start the real product, wait for its port, run the kit about 70 s at reduced scale, skip a warm-up, require ≥ 30 steady seconds with live traffic and ≥ 95% PASS, and the business metric flowing. Print tails and every FAIL second.
6. [script] Push to the kits repo; CI runs that folder. On failure, read the server log, find the real cause, fix, push. Never weaken the check; tolerate only proven shared-runner noise.
7. [script] Rerun on unchanged code until 2–3 green runs, then list this kit's result in every run since the last code change. Any failure there = flaky; fix it.
8. [judgement] Write the kit page from the reference template (sections below), with the CI numbers labelled honestly.
9. [script] Build the page: zip the kit and inline it, generate the one-paste setup script, inline the logo. Screenshot it headless and check masthead, diagram and kit band for overlaps.
10. [script] Repo folder: kit, company README (with write-up link and slide PDF), `ci.sh`; add one row to the repo's table (Account · Use case · Folder).
11. [script] Maintenance: nightly CI over every kit; a watch list for flaky kits; when a CI failure teaches something new, add it as a numbered lesson to the playbook and sweep older kits for it.

## Final format (keep it intact)
Layout: one long page with a dark masthead (logo, "Prepared for" line, headline, subtitle, byline), an "In short" three-row table, prose sections with tables and an architecture diagram, a dark kit band with the setup buttons, and a legal footer (see the sketch below). Worked example: write your own in `examples/<customer>.md` (not included).

```
KIT PAGE (one long page, product brand, "Prepared for <Account> <team>")
  <Use case> for <Account>, on <Product>          (same headline as the slide)
  subtitle: what <Account> does today + what the product carries + "a kit you can run in 15 minutes"
  byline: <product, OSS> · <month year> · <version>
  ── In short ──  THE JOB | THE PROPOSAL | THE KIT
  What <Account> has already told us   (WHAT | AS PUBLISHED table + one real quote with link)
  Where the time goes                  (why tail latency or freshness matters here)
  [SVG architecture: their stack unchanged + product lane beside it + read-only bridge]
  The design                           (bold rule + one-line reason, 4–6 rules; 2 short real code snippets)
  ▓ KIT BAND ▓  Run it in 15 minutes — [Copy setup script] [Open on GitHub ↗]
                setup line, run commands, sample output, file list
  Tests that match your peaks          (numbered: peak, flood/noisy neighbour, rebuild/replay)
  CI result paragraph + "what the numbers mean" (shared 2-vCPU runner, reduced scale, client-side)
  Then run it on your traffic          (bridge command)
  What a 2–4 week evaluation measures  (MEASURE | HOW table)
  What <product version> has today, and what it doesn't   (honest table)
  Hosting standard line · CTA · legal footer

REPO  <kits-repo>/
  README.md          table: Account · Use case · Folder
  .github/workflows/kits.yml   push = changed kit folders only; manual = named kits; nightly = all
  <slug>/            kit files · README.md (company-specific) · ci.sh · <slide>.pdf
```

## Rules (general, dated)
Copy and process
- The kit runs beside the account's stack; the bridge only reads from their system, never touches their producers.
- One shared repo with one folder per account, real company names; share an account its folder link.
- On the kit page, one way to get the kit: the kit band's Copy setup script and Open on GitHub buttons; no "two ways" text.
- Never say the repo is private.
- Numbers in copy match the CI runs, as ranges over the green runs, labelled "shared 2-vCPU runner, reduced scale".
- Print the business metric every second; it matters as much as latency.
- Two to three green CI runs on the final code, and no failure of this kit in any run since the last change, before reporting.
- Fix causes, not symptoms; never loosen a CI check to pass.
- Only the orchestrator publishes; kit agents report back.
- Hosting claims use the profile's standard line; audit every page against it.

Engineering lessons found by CI (true for any streaming or networked product)
- In containers, bind servers to 0.0.0.0, not loopback, or clients hang silently.
- Readers must wait for topics or queues to exist; whoever reads a resource another process creates should create it if missing.
- Check every SDK call against the current type stubs; don't assume arguments from older docs.
- Route by key with one batch per partition, sent concurrently; never one send per key.
- Carry a per-key sequence and the resulting value, not a delta; readers drop stale sequences.
- One client connection per reader group and per producer.
- A new reader first replays history: don't count replay as live latency; mark caught up only after a whole second within budget.
- Disable Nagle on small-message connections.
- Commit reader offsets about once a second, never per poll; no slow awaits inside a read loop (queue writes to a separate task).
- For tight latency budgets read explicit partitions directly rather than through a group reader.
- Freeze or tune the language GC in long-running scripts; batch noisy-neighbour generators too.
- Schedule periodic work from its due time, not from "now".
- CI summary parsers skip unparseable lines instead of crashing.
- Shared-runner disk stalls: flush dirty pages continuously (sysctl) before the server starts, with a comment why.
- In shell checks, don't rely on `set -e` with `a && b`; use an explicit `if ! (...); then exit 1; fi`.
- Judge a live-vs-delayed comparison against the same prior state; count requests sent while a reader was offline separately.

## Approval gates
- ⛔ Making the kits repo public, and inviting any account as a collaborator.
- ⛔ Publishing the kit page and adding it to the report (may be pre-approved per account; record it in the run record).
- ⛔ Sending a kit link to anyone at the account.

## Outputs
- Per account: kit code, `ci.sh`, company README, kit page HTML (zip + setup inlined), the green CI run links and numbers
- One row in the kits repo table; the kit URL for one-slide-pitch and the report's kit registry
- Playbook lessons added; status-file line; run record in profile-<customer>/runs/12-trial-kit.md

## Next action
- Kit URL and CI numbers → one-slide-pitch (11) CTA and copy.
- Nightly failures → fix the kit, republish its page, refresh the report bundle.
- A kit an account runs → relationships (10) and a 2–4 week evaluation plan.
