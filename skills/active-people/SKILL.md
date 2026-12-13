---
name: active-people
description: Use to build or refresh the "people and community" section of a market map for any product - one list of the people already around the product and its category (builders, contributors, engineers at target accounts, alumni who can introduce, trusted voices), with what each built or talks about, a first step and public profiles. The only input is the customer profile; the skill finds the people, their companies and their profiles live from the internet.
---

# 06 · Active people

## Purpose
Know the humans before any outreach: who already builds on or contributes to the product, which engineers at target accounts have shown interest, who used to work at a target and can introduce, and whom the category's engineers trust. One list, one first step per person. Feeds target-companies (people on each account row), relationships (CRM) and the post-* skills (who to tag, who to ask for review).

## Input
| Input | What it is |
|---|---|
| `profile` | The customer profile (profile-<customer>/profile.md), generated live from the company URL: product, category, own repos/community, target regions, voice |

Nothing else is given. Everything below is found live by the skill.

## What the skill finds on its own (live)
| It finds | How |
|---|---|
| The product's own community | Contributors, PR and issue authors, discussion participants, stargazers and forks with a company listed (GitHub REST/GraphQL, GH Archive, OSSInsight) |
| Builders | Public repos and packages that depend on the product (code search in manifest files, registry reverse-dependencies, "powered by" pages, connectors in other projects) |
| Engineers at target accounts | Community members whose company matches a target account; engineers who filed category issues (from developer-problems) |
| Alumni | People who worked at a target account and now sit elsewhere (GitHub bio/company history, LinkedIn) |
| Voices | Writers, podcasters and speakers on the category: HN top commenters and submitters, conference talks, newsletters, well-known blogs |
| Profiles | GitHub company, location, bio, followers; links the person publishes (GitHub `social_accounts`, personal site); LinkedIn by name + current company |
| Section title | Written in the product's voice from the profile, with the real count |

For SaaS or non-OSS products: review-site reviewers' companies, community-forum members, LinkedIn posters on the category, user-group organisers (GTM-Phases Appendix A).

## Steps ([script] = can become code, [judgement] = stays a model prompt)
1. [script] Pull the product's community from its repos (last 12 months of contributors, issue/PR authors, commenters; stargazers with a company or ≥50 followers). Save raw pulls with the date.
2. [script] Find builders: code search for the product in Cargo.toml / go.mod / package.json / pom.xml / requirements, registry reverse-deps, connectors in other projects.
3. [script] Normalise each person's company field; match to target accounts with alias patterns; list every match and check false positives by hand.
4. [judgement] Find voices on the category (HN, talks, blogs) and alumni of target accounts.
5. [script] Fetch profiles: GitHub fields and self-published links (`social_accounts`, blog field).
6. [judgement] LinkedIn: self-listed link (mark ✓) → else a match by name + current company in a logged-in browser, search only (mark probable when the slug fits but the name differs) → else a prefilled "Search LinkedIn" link. Never connect, message or view in a way that notifies.
7. [judgement] Tag each person with one relationship: builds on it / contributor / engineer at a target / alum, can refer / voice. Write "what they built or talk about" in one factual line with a link to the commit, issue, PR or post.
8. [judgement] Write one concrete first step per person tied to what they did (fix their issue, co-publish, invite to review, ask for an intro). Pick about 10 "contact first".
9. [script] Attach each person to their target account (for target-companies rows), write the data into the map, rebuild, check in a screenshot, publish after approval.

## Final format (keep it intact)
Layout: a section header and one-line subtitle, a row of filter pills, then one table of people (see the sketch below). Data shape: `format/data-shape.json`. Worked example: write your own in `examples/<customer>.md` (not included).

```
05 · PEOPLE AND COMMUNITY
<N> people already around <product/OSS project>, in one list
<One line: builders, contributors, engineers at target accounts, alumni who can
 introduce, and the voices engineers trust on <category>.>

(Contact first 10) (All N) (Builds on <product> n) (Contributors n) (Engineers at targets n) (Alumni n) (Voices n)
┌─────────────┬──────────────┬──────────────────┬────────────────────┬──────────────────┬────────────────────────┐
│ PERSON      │ COMPANY AND  │ RELATIONSHIP     │ WHAT THEY BUILT OR │ FIRST STEP       │ PROFILES               │
│             │ ROLE         │                  │ TALK ABOUT         │                  │                        │
├─────────────┼──────────────┼──────────────────┼────────────────────┼──────────────────┼────────────────────────┤
│ Name        │ Company      │ [BUILDS ON X]    │ One factual line,  │ One concrete     │ GitHub · LinkedIn ✓ ·  │
│ [CONTACT    │ Role         │                  │ with #issue / PR   │ step             │ X · Bluesky · Site     │
│  FIRST]     │ Target       │                  │                    │                  │ (or Search LinkedIn)   │
│ @login·city │ account: Y   │                  │                    │                  │                        │
└─────────────┴──────────────┴──────────────────┴────────────────────┴──────────────────┴────────────────────────┘
first 8 rows, then [Show all N people]
Sources line at the bottom.
```
- Filter pills in one row, "Contact first" first; one coloured chip per relationship.
- "Target account" shows in the company cell when the person maps to one; the person also appears inside that account's row in target-companies.
- No community plan, no "how to read" text, no explanation of the LinkedIn marks in the section.

## Rules (general, dated)
- The only input is the customer profile; find people, companies and profiles live.
- One combined list, not separate lists per source; people also roll up into their target account's row.
- Each person: company name, GitHub, social accounts and what they talk about.
- LinkedIn lookup is search only, by name with a company filter; never connect, message or notify.
- Lead with a "Contact first" filter, not a separate "start with these" panel or a community-plan block.
- Drop intro lines that say where the list came from or explain the LinkedIn marks; keep the subtitle short and a little larger.
- Every profile link opens in a new tab.
- Never show private contact details (emails, saved drafts) in a shared page; they live in the CRM.
- Never present a person or company as a user or customer without a public source (GTM-Phases G7).

## Approval gates
- ⛔ The "contact first" list and first steps, before anyone is contacted.
- ⛔ Publishing the map.
- ⛔ Any message, invite, comment or connection request: drafts only; a person sends them.

## Outputs
- `community.json` (one row per person, see data shape), raw pulls (GitHub profiles, social links), method notes
- People per target account (input to target-companies)
- The published people section (map version)
- A run record in profile-<customer>/runs/06-active-people.md

## Next action
- People → their account rows in target-companies.
- People and companies → relationships (CRM load, email enrichment).
- Builders and voices → reviewers and co-authors for blog-writer and post-*; their new activity → public-signals.
