---
name: relationships
description: Use to find warm paths into target accounts through the seller team's own connections, and to load the market map's people and companies into the CRM with the fields outreach needs (relationship, what they built, first step, target account, priority, pitch links), then enrich contact details. The only input is the customer profile; per run the team's connection exports are the trigger, and accounts and people come from target-companies and active-people.
---

# 10 · Relationships

## Purpose
Turn the account and people lists into reachable humans: who on the seller team already knows someone at each account, which people should be contacted first, and one CRM that holds every person and company with the context needed to write a first message. Feeds one-slide-pitch, outreach drafts and public-signals.

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md): team members, CRM in use, regions |
| Per-run trigger | Each team member's connection export (LinkedIn CSV/XLSX), provided by them. Never published. |

Accounts come from target-companies and people from active-people. Everything else is found live.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| Account aliases | Brands, subsidiaries, parent and old names per account (company sites, news) |
| Warm matches | Connection company field matched to accounts by alias patterns; title ranked by seniority and technical role |
| CRM state | Existing objects, attributes, lists and records (CRM API) before any write |
| Company firmographics | The CRM's own enrichment from the company domain; checked by hand |
| Contact details | Work email lookups (enrichment tools), then public emails people publish on their own site or GitHub profile |

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Load every team member's export; merge; keep who owns each connection; drop rows with no company.
2. [script] Match company to accounts with alias regexes (anchor short names, e.g. `^acme`); [judgement] review matches for false positives (same-name companies, ex-employees still listing the old company).
3. [script] Rank: seniority 1 = CTO/Chief, 2 = VP/Head/GM, 3 = Director/Distinguished, 4 = Principal/Staff/Lead/EM; flag technical titles; keep top ~8 per account. Mark people known to more than one team member and accounts with no path.
4. [script] Write per-account counts (total, per team member) and top people to `connections.json`; only counts and top people reach the map's Network column and filter.
5. [script] Read the CRM schema; create missing attributes for the map fields (see `format/crm-fields.json`). Ask before changing the data model.
6. [script] Upsert companies by domain first, then people linked to current company and, separately, to target account. Long text ("what they built") goes in a note or long-text field, not the description.
7. [judgement] Check the CRM's auto-enrichment for wrong matches (same-name company on a different domain) and fix or clear them; leave a field blank rather than guess.
8. [script] Enrich emails: work-email lookup by name + company (+ LinkedIn URL to separate namesakes); then public emails from personal sites. Skip people with no company or only a first name/username.
9. [judgement] Write only clear matches (name and company agree); hold doubtful ones and list them. Prefer work emails; keep personal ones as secondary. Never use commit-author emails.
10. [script] Verify every write by reading records back; record counts and gaps in the CRM folder README.

## Final format (keep it intact)
No visual of its own. Data shape: `format/data-shape.json` (connection match per account). CRM field template: `format/crm-fields.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
Market map, target section:  … │ NETWORK (A / B) │   filter: Network = All | Has a connection | No connection
                                  │ 4 · A 0 · B 4   │
                                  │ top people ▸    │
CRM:
 People ── current company ──▶ Companies
        └─ target account ───▶ Companies
 People fields:   relationship · what they built (note) · first step · contact first · profiles · lead source
 Company fields:  priority · industry · country · stack · tech leader · pitch · use case · slide · kit · repo
 Views: columns for relationship, what they built, first step, target account
```

## Rules (general, dated)
- The only input is the customer profile; connection exports are provided per run by their owners and never published raw.
- Match on company aliases, then review false positives before anything is shown.
- Show counts and the most relevant people per account; no clutter in the account row.
- Load every field the map already holds (profiles, what they built, first step, target account, pitch and kit links); nothing the map knows should be missing in the CRM.
- Show the outreach fields as columns in the main view; put "what they built or talk about" in notes, not the description.
- Match companies by domain and verify the CRM's auto-enrichment; same-name companies get mis-matched.
- Count records after loading; explain any count that differs from the source (auto-created records from synced email).
- Prefer professional emails over personal ones; keep both when both exist.
- Don't use commit-author emails; don't guess addresses from a company pattern.
- Enrichment tools sign in by OAuth only; never ask for passwords. Note whose workspace and credits a tool uses before running it.
- Keep CRM contents, emails and record IDs out of shared pages and out of general skills.

## Approval gates
- ⛔ Any write to the CRM (create, update, data-model change).
- ⛔ Running paid enrichment (credits) on a list.
- ⛔ Any message or intro request: drafts only; saved drafts are never sent by the skill.

## Outputs
- `connections.json` (per account: counts per team member, top people), never published with raw exports
- CRM records: companies, people, notes (public signals per company), custom attributes, a view
- Local CRM folder: payload builder script, raw extracts, record-ID maps, enrichment results with sources, README
- A run record in profile-<customer>/runs/10-relationships.md

## Next action
- Contact-first people with emails → outreach drafts for approval.
- Accounts with a warm path → ask the connection owner for an intro (draft).
- Accounts with no path → public-signals and community routes (active-people).
