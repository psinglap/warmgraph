# GTM Research and Pitch Engine: Phase Rules

One input, a company URL, produces the same report for any company: an interactive market map with seven sections, plus a pitch kit for each target account. The visuals and data change per company. The structure, phases and rules stay fixed.

Examples below are hypothetical and use placeholders such as <product>, <category> and <incumbent>. Write your own worked example in `examples/<customer>.md` (not included).

---

## How to read this

Each phase lists:
- **Goal:** why the phase exists.
- **Inputs:** what it needs from earlier phases.
- **Actions:** every step, in order.
- **Rules:** quality bars and things never to do.
- **Output:** the files it writes and the report section they feed.
- **Varies by company:** what to decide per company instead of copying another company's run.

Throughout, **"the company"** means the company whose URL was given, the seller. **"Accounts"** are the companies it sells to.

---

## Global rules (apply to every phase)

**G1 · Evidence**
- Every fact carries a source URL and a date.
- Never invent a URL, a number or a quote. If you can't find something, write "not found".

**G2 · Labels**
- Tag each fact by who made the claim:
  - `[V]` verified primary source
  - `[VENDOR]` the company's own claim
  - `[INDEP]` independent source
  - `[COMPETITOR-RUN]` a competitor's own test
  - `[UNVERIFIED]` a search snippet only
- Tag people and leaders by how fresh the source is:
  - **V:** a source from the last 18 months
  - **P:** an older source
  - **U:** unconfirmed

**G3 · Freshness**
- Record the retrieval date on every pull.
- Prefer sources from the last 18 months. Flag anything older.

**G4 · Keep raw data**
- Save every API pull as raw JSON/CSV in a persistent project folder, never in /tmp.
- The report reads from the cleaned data, and the cleaned data is rebuilt from the raw pulls.

**G5 · Claims register**
- Every number the company will say publicly goes into one register with its source.
- Copy may use only numbers in the register. Mark any that can't be traced (e.g. headline multipliers on a sales slide that no published benchmark backs).

**G6 · Standard lines**
- Facts that are easy to get wrong become one fixed sentence, reused everywhere.
- Examples: hosting regions, licence, what the product does not do yet.
- Example: "<Product> Cloud runs on <cloud A> or <cloud B>, or in your own account; on <cloud C>, run <OSS project> self-hosted."

**G7 · Honesty**
- Say what the product can't do yet.
- Never present a company as a customer, partner or user without a public source.
- Never say a repo is private.
- Label test hardware: "shared 2-vCPU runner".

**G8 · Copy style**
- Plain words, product-marketing voice.
- **Headline formula:** use case + account + company name ("Real-time <use case> for <Account>, on <Company>"). No clever taglines.
- Always name the company alongside its open-source or product brand.

**G9 · Links**
- Every link opens in a new tab.
- Everything is bundled behind one shareable report link.

**G10 · Budgets**
- Each research task gets a search budget (default 15–30 searches/fetches) and a stated method and list of gaps at the top of its note.

**G11 · Parallelism**
- Independent research slices run as parallel agents with one shared brief.
- One orchestrator merges, de-duplicates and checks.

**G12 · Status log**
- One status file records each phase's result, counts, dates and open issues.
- Any run can resume from it.

---

## Phase 0 · Intake and setup

**Goal:** Turn a URL into a project configuration.

**Inputs:**
- Company URL.
- Optional:
  - target regions (default: the company's main markets), number of target accounts (default 200), and the sales goal;
  - the seller team's LinkedIn connection exports;
  - known customers;
  - a sample slide or pitch to match.

**Actions:**
1. Create the project folder and folders for raw data, notes, report source and kits.
2. Fetch the homepage, product, pricing, about, docs, blog, careers and customers pages.
3. Classify the **product type**:
   - developer infrastructure or open source;
   - B2B SaaS;
   - data or AI platform;
   - hardware or IoT;
   - fintech or regulated;
   - consumer.

   This choice selects the source packs used in Phases 3–6 (see the Appendix).
4. Name the **category** in one line ("<what the product is, in the buyer's words>").
5. Write `config.json`: company, URL, category, product type, regions, account target, source packs, seller names, CTA email.

**Output:** `config.json`, an empty status log.

**Varies by company:** the product type drives which platforms are searched in later phases.

---

## Phase 1 · Company and product deep-dive

**Goal:** Know exactly what the company sells and what it can and can't claim.

**Actions:**
1. **Product:**
   - core technology;
   - deployment options (managed, bring-your-own-cloud, self-hosted; which clouds and regions);
   - interfaces, APIs and SDKs;
   - integrations.
2. **Commercials:** pricing tiers, free tier, enterprise features (RBAC, audit, SSO), compliance (SOC 2, ISO 27001, HIPAA, regional data rules).
3. **Company:**
   - founders and leaders;
   - headcount;
   - funding and investors (PitchBook, Crunchbase, press);
   - open-source governance (foundation status, licence).
4. **Proof:**
   - named customers and case studies;
   - "powered by" lists;
   - published benchmarks;
   - talks and analyst mentions.
5. **Roadmap:**
   - what has shipped (release notes, changelog);
   - what is in progress;
   - what is missing compared with the category leader.
6. Start the **claims register** (G5) and the **standard lines** (G6).
7. Write the "What the company is" summary in three parts: strong today, proven, on the roadmap.

**Output:** `notes/product.md`, `claims.json`, `standard_lines.md`.

**Example:**
- Core technology: <language>, <architecture choices>, <key feature> in <version>.
- Missing: <incumbent> API compatibility, <feature>, <feature>, <compliance certification>.
- Reference customers: <public customer A> and <public customer B>.

---

## Phase 2 · Category and competitor identification

**Goal:** Find every alternative a buyer would consider.

**Actions:**
1. List the competitors in four groups:
   - **Incumbent:** the default choice (e.g. <incumbent> and its commercial vendor).
   - **Direct:** same category, newer (e.g. <competitor A>, <competitor B>, <competitor C>).
   - **Cloud-native:** hyperscaler services (e.g. each major cloud's managed service for the category).
   - **Adjacent:** solve part of the job (e.g. <adjacent tool A>, <adjacent tool B>).
2. Write one battlecard per competitor:
   - what it is, pricing model, strengths, weaknesses;
   - recent moves (M&A, launches, price changes);
   - where the company beats it and where it loses;
   - landmines to avoid.
3. Track market events that change the story (e.g. a large vendor acquiring the incumbent's commercial company).

**Output:** `notes/competitors.md` (about 10–15 battlecards).

**Varies by company:** the competitor groups. A SaaS company's "incumbent" may be spreadsheets or a legacy suite.

---

## Phase 3 · Benchmark identification and collection

**Goal:** Define the measures a buyer uses to choose, and find where the company wins on them.

**Actions:**
1. **Identify the decision metrics for the category.** Do this first, from buyer sources: RFP templates, analyst criteria, comparison posts, docs headings, and the "how we chose X" posts that engineers write.
   - Infrastructure example: p99/p99.9 latency, throughput, resource footprint, cost.
   - Other categories: accuracy, recall, time to value, uptime, price per unit, setup time.
2. For each competitor and metric, collect **published** results:
   - the vendor's benchmarks;
   - independent tests and academic papers;
   - competitor-run comparisons.

   Label each (G2).
3. Normalize units and note the test conditions (hardware, payload, configuration). Never present unlike tests as a race; show them as ranges or orders of magnitude.
4. Pick the **2–4 dimensions where the company clearly wins**. These become the report's "winning points" and the axes for Phase 7.
5. Note where the company loses, honestly. Rows where it loses stay in the report.

**Output:**
- `notes/benchmarks.md`;
- `benchmarks.json`: system, metric, value or range, source, label, date.

**Report:** Section 03 (benchmark board).

---

## Phase 4 · Adoption and market size

**Goal:** Show the size of the market the company sells into, and its own momentum.

**Actions:**
1. Pull the adoption numbers for the company and each competitor that apply to the product type:
   - **Open source:** GitHub stars and 12-month growth (GitHub API, OSSInsight star history), forks, contributors, releases.
   - **Package downloads:** PyPI (pypistats), npm, crates.io, Maven Central, Docker Hub, NuGet, Go module proxies.
   - **SaaS:** review counts and ratings (G2, Capterra, TrustRadius), web traffic estimates, app store ranks, public customer counts.
   - **All types:** job posts that mention the tool (as an adoption proxy), community size (Discord, Slack, forum members).
2. Pull **market anchors**: public filings (10-K customer counts, ARR bands), vendor surveys, analyst sizing, "used by X% of Fortune 100" claims.
3. Compute growth rates and the company's position. Frame it positively: the incumbent's installed base is the company's market.
4. Add tooltips explaining each metric ("what crates.io downloads mean").

**Output:** `raw/adoption/*.json`, `notes/adoption.md`.

**Report:** Section 01 (usage and adoption).

---

## Phase 5 · Where competitors concentrate

**Goal:** Find which industries and regions each competitor owns, and where they are open.

**Actions:**
1. For each competitor, count **published** customer logos and case studies by industry and region. Don't estimate totals.
2. Build a competitor × industry heatmap rated H/M/L, plus a geography column.
3. For regulated industries (fintech, health, government), list the buyer requirements:
   - vendor risk (SOC 2, ISO 27001);
   - audit rights;
   - data-residency rules by country (e.g. a national regulator's data-localisation rules).

   Decide whether the company can sell there now, later, or only through a partner.
4. Name the **open lanes**: industries where the company's winning metrics matter and competitors are thin.

**Output:** `notes/competitor_verticals.md`, `heatmap.json`.

**Report:** Section 03 (heatmap).

---

## Phase 6 · Pain mining: what users struggle with

**Goal:** Measure, from real public evidence, the recurring problems users of the incumbent and its alternatives face, and which of them the company solves.

**Actions:**
1. **Choose the sources** from the source pack for the product type (Appendix):
   - **Developer infra:**
     - GitHub issues on the incumbent's clients, operators and competitor repos (e.g. 10–20 repos);
     - the incumbent's own tracker (e.g. its JIRA);
     - Stack Overflow tags;
     - Hacker News (Algolia API);
     - Reddit, Lobsters, dev.to, Discord/Slack archives.
   - **SaaS:** G2/Capterra reviews (the "dislikes" fields), Reddit, community forums, support forums, app store reviews.
2. **Pull everything through the APIs**, and save the raw data (G4).
   - Remove pull requests and issues filed by bots or CI.
   - Record which sources blocked access (e.g. a site that rate-limits or blocks automated access).
3. **Build the problem taxonomy:**
   - Start from 15–20 candidate themes drawn from the battlecards and the decision metrics.
   - Match titles and labels against keyword patterns, with a broad pass and a strict pass.
   - Merge themes down to about 10–12 recurring problems. Counts are floors; say so.
4. **For each problem, record:**
   - volume per source;
   - engagement (comments, reactions);
   - trend over the last 4 years, as a share of issues;
   - most-affected languages or segments;
   - 4–5 exemplars with quotes checked by hand and their links.
5. **Rate the company's fit** for each problem: solved today / partly / not a fit, with a one-line reason.
6. **Link authors to companies** using their profile's company field. This gives "engineers at account X filed N issues about problem Y", which feeds Phases 8–10.
7. **Mine the company's own tracker:** human-filed issues, open issues from external users, and feature requests. This shows its own gaps and its most active outside users.

**Output:** `raw/pain/*`, `pain.json` (problems, counts, exemplars, fit), `notes/pain.md`, `author_companies.json`.

**Report:** Section 02 headline, e.g. "<N> recurring problems from <total> GitHub issues across <R> repos…".

---

## Phase 7 · Use-case taxonomy and the "where we win" map

**Goal:** Turn product strengths, pains and industries into a fixed list of use cases, each placed by whether the company wins.

**Actions:**
1. **Derive use cases** by crossing three lists:
   - workloads where the winning metrics from Phase 3 decide the outcome;
   - problems from Phase 6 the company solves;
   - industry workloads found in the account research (Phase 8 feeds back into this).

   Aim for about 15–20 non-overlapping use cases, each with a short key (e.g. `tel`, `geo`, `fraud`, `meter`…).
2. **For each use case write:**
   - a plain name;
   - the job it does;
   - its requirement on each winning dimension (e.g. latency budget in ms, retention in hours);
   - which system wins today;
   - typical industries;
   - example companies.
3. **Place each use case on a 2-axis chart** built from the two most decisive dimensions. Colour by result: **company wins / contested / another system wins**. Add a marker for "needs a missing feature" (e.g. needs <incumbent> API compatibility).
4. **Readiness tier** for each use case:
   - **pitch now**;
   - **with a design partner**;
   - **after roadmap item X** (one tier per missing feature);
   - **works alongside an existing system**.
5. Write the industry × use case "where it wins" view.

**Output:** `usecases.json` (key, name, axes values, result, tier, industries).

**Report:** Section 04.

---

## Phase 8 · Industry selection and target accounts

**Goal:** Build the list of named accounts to sell to, prioritized.

**Actions:**
1. **Pick the industries**:
   - where the "pitch now" use cases concentrate;
   - where Phase 5 found open lanes;
   - where budgets exist (from CTO criteria and budget research).

   Include industries the obvious list misses (e.g. media, ad tech, SaaS/observability, gaming, AI-native).
2. **Pick the regions and the account filter.**
   - Example: two main regions; well-known brands, Series D or later, or public.
   - Size the target count per region × industry slice.
3. **Run one research agent per region × industry slice** with a shared brief. Each one returns accounts with these fields:
   - name and country;
   - industry;
   - **stack evidence**: what they run today, with a source (engineering blog, case study, job post, talk);
   - **technology leader**: name and title, tagged V/P/U;
   - a one-line, factual pitch: the use case at this account;
   - **signals**: type, text, URL, month (Phase 9);
   - use-case keys from Phase 7.
4. **Merge, de-duplicate and fix names** (parent brands, subsidiaries).
5. **Priority score:**
   - **P1** = strong fit and a strong recent signal;
   - **P2** = good fit;
   - **P3** = longer shot.

   Raise the priority of accounts that have people signals (Phase 6 authors, Phase 10 contributors) or warm connections (Phase 11).

**Output:** `companies.json`.

**Report:** Section 06 list.

**Scale to expect:** about 200 accounts across about 10 industries, split roughly into a quarter P1, the rest P2 and P3.

---

## Phase 9 · Account signals

**Goal:** Give each account a reason to reach out now.

**Actions:**
1. For each account, search the **signal types**:
   - **job posts** naming the incumbent or the problem;
   - **engineering blog** posts about the stack or the pain;
   - **GitHub**: the account's org repos, and issues its engineers filed (from Phase 6);
   - **conference talks** (category conferences, QCon, etc.);
   - **news**: funding, launches, outages, migrations;
   - **migration** away from the incumbent;
   - **language or technology affinity** (e.g. the product's implementation language);
   - **direct mentions** of the company or its open-source project.
2. Keep only signals with a URL and a month, preferably from the last 18 months.
3. Turn the signal types into filters (Phase 16, Section 06).

**Output:** signals inside `companies.json`.

**Scale to expect:** several hundred signals, covering most accounts.

---

## Phase 10 · People at accounts, community and voices

**Goal:** Know the humans: who to contact, who already uses the product, and whom engineers trust.

**Actions:**
1. **People at accounts:**
   - leaders from Phase 8;
   - engineers who filed relevant issues (Phase 6);
   - engineers who wrote the blog posts or gave the talks (Phase 9).
2. **The company's own community** (if open source or community-led):
   - contributors and pull-request authors;
   - issue authors;
   - discussion participants;
   - stargazers with a company listed;
   - repos and packages that depend on the product (GitHub dependents, reverse dependencies).

   Sources: GitHub REST and GraphQL, GH Archive (via play.clickhouse.com), OSSInsight, code search.
3. **Builders:** people with public projects built on the product.
4. **Alumni:** people who worked at both the seller and a target account, who can introduce.
5. **Voices:** writers, podcasters and speakers engineers trust on the category.
6. **Profiles for each person:**
   - **GitHub:** company, bio, and links they publish themselves (GitHub's `social_accounts` API);
   - **LinkedIn:** a self-listed link (✓), else a match by name and current company in a logged-in browser, else a prefilled search link;
   - X, Bluesky, personal site.
7. Tag each person: **builder / contributor / engineer at target / alumni / voice**, with "what they talk about" in one line.
8. Write the community plan: how to engage each group (invite, comment, co-author, feature).

**Output:** `people.json`, `community_plan.md`.

**Report:** Section 05, plus people shown on the account rows.

**Scale to expect:** dozens of community people, most with a LinkedIn profile; issue authors at a good share of the accounts.

---

## Phase 11 · Warm network matching

**Goal:** Find warm paths into each account through the seller team's own connections.

**Actions:**
1. Load each team member's LinkedIn connections export (CSV or XLSX) and merge, keeping who owns each connection.
2. **Match** the company field to accounts using alias patterns per account (brands, subsidiaries, old names), with fixes for false positives.
3. **Rank** each match:
   - seniority 1–5, from CTO down to staff or lead;
   - a flag for technical roles;
   - keep the top ~8 per account.
4. Mark people connected to more than one seller, and the accounts with no path.
5. Add a **network** filter: has connection / none.

**Output:** `connections.json`, never published with raw exports.

**Scale to expect:** matched people at roughly half of the accounts; only the top people per account are shown in the map.

---

## Phase 12 · Distribution platforms

**Goal:** Find every place the company's buyers and users pay attention, size each one, and decide how the company should show up there.

**Inputs:**
- product type and regions (Phase 0);
- ICP and buyer roles (Phases 1 and 8);
- where each problem is discussed (Phase 6);
- people and voices (Phase 10);
- competitors (Phase 2).

**Actions:**
1. **List channels by family.** Search each family that fits the product type (Appendix A, Distribution column):
   - **Communities:** subreddits, Discord and Slack servers, forums, Stack Overflow tags, Hacker News, Lobsters, LinkedIn groups.
   - **Social platforms:** LinkedIn, X, YouTube, Bluesky, and for consumer products TikTok and Instagram. Note which formats do well, from the company's and competitors' top posts.
   - **Newsletters and podcasts:** name, audience, sponsorship or guest route, contact route.
   - **Events:** conferences, meetups, Luma communities; city, date, audience, cost and CFP deadline.
   - **Directories and launch sites:** Product Hunt, Show HN, G2, Capterra, TrustRadius, alternativeTo, awesome-lists, category landscapes (e.g. the CNCF landscape).
   - **Marketplaces and integration directories:** AWS, GCP and Azure marketplaces, app stores (Salesforce, HubSpot, Slack, Shopify, Zapier, Vercel), and ecosystem projects the product plugs into (e.g. Testcontainers, Helm, a standard benchmark harness).
   - **Media, analysts and creators:** trade press, analysts, writers and creators who reach the ICP.
   - **Answer engines and search:** the questions buyers ask, and who ranks or is cited for them today in search and in AI assistants.
2. **Record each channel:**
   - name, family, URL, region;
   - audience size with source and date (G1); write "not found" when there is no published figure;
   - activity (posts or episodes per week);
   - relevance to the ICP: H/M/L;
   - who holds it: neutral, a competitor, or the company;
   - **rules:** self-promotion policy, disclosure required, moderator limits (mandatory field);
   - best format, cadence, cost;
   - how posting works: automatic, manual or through a partner;
   - which problems (Phase 6) and use cases (Phase 7) it fits.
3. **Map competitor distribution:** where each competitor shows up, and which channels it owns or sponsors (e.g. a competitor-run Slack community).
4. **Classify and pick:**
   - **owned** (the company runs it), **rented** (someone else's audience: talks, sponsorships, guest posts), **earned** (press, voices, organic mentions), **partner** (marketplaces, integrations);
   - rank by relevance × reach × access;
   - pick about **5 channels to own**, about **5 to rent**, and an **earned-media target list**.
5. **Hand off:**
   - to Phase 13: the picked channels become the channels in each play;
   - to Phase 14: posts are written for these channels and follow their rules;
   - to signal monitoring: communities and events become sources and keywords to watch.

**Rules:**
- Never claim membership, sponsorship or a partnership without a public source (G7).
- Never post where the rules forbid it. Follow each channel's disclosure rule word for word.
- Record which sources blocked access.
- Don't write a calendar; write the cadence and the way to show up.

**Output:**
- `distribution.json`: family, name, url, audience, audience_source, date, region, relevance, holder, rules, disclosure, format, cadence, cost, method, pick, problems[], usecases[];
- `notes/distribution.md`.

**Report:** Section 07 (where to distribute).

**Varies by company:** the families that matter. Developer tools lean on communities, GitHub and ecosystem projects; B2B SaaS on review sites, marketplaces, newsletters and LinkedIn; consumer products on social platforms and creators.

**Example shape:** a competitor-run Slack (~tens of thousands), two large subreddits (~hundreds of thousands), a category conference (~10K+), the company's own Discord (~hundreds). List gaps left to fill, e.g. newsletter and podcast sizes, directories, marketplaces and press.

---

## Phase 13 · Growth playbook (developer or community strategy)

**Goal:** Plan how the company becomes visible to the people found above.

**Actions:**
1. Audit the company's current presence:
   - GitHub orgs, docs, blog;
   - community channels;
   - package listings;
   - presence on Stack Overflow, HN and Reddit.
2. Study **how competitors grow**: about 10 tactics, such as example repos, benchmark repos, integrations in popular tools, Testcontainers modules, Helm charts, calculators, conference programs and champions.
3. Map **where each problem is discussed** (platform × problem), using the channels from Phase 12.
4. Write about **five plays**. Each play states its audience, the asset, the channel and how to measure it. Don't write a calendar; write the ways.

**Output:** a strategy page with eight fixed sections:
1. Plays
2. Problems → fixes
3. Where pain is discussed
4. The company on GitHub today
5. What competitors do
6. Showcase repos
7. People to engage
8. Voices

---

## Phase 14 · Proof assets for each problem

**Goal:** For each problem the company solves today or partly solves (Phase 6), make the proof, not just a plan.

**Actions:** For each problem, produce five assets in the company's voice, as a product marketer at the company:
1. **Blog post**, with visuals and a real scenario.
2. **Doc**: a how-to or reference page.
3. **Code**: a working contribution or example repo. Where possible, contribute to an ecosystem project (e.g. Testcontainers module, benchmark-harness driver, Helm chart, metrics exporter, TCO calculator).
4. **Preview page** of the code.
5. **Ready-to-post answers** for the platforms where the pain is discussed (HN, Reddit, Stack Overflow, LinkedIn, dev.to), with disclosure. These stay as **drafts** until a human posts them.

Push all code to one public repo, with one folder per problem. Link every asset from the report row for that problem.

**Output:** a proof repo, 5 × N assets.

**Report:** each Section 02 row ("the company's answer · proof to review").

---

## Phase 15 · Use-case write-ups and showcase repos

**Goal:** One technical article and one runnable repo for each use case that can be pitched now or with a design partner.

**Actions:**
1. Write the article as a tech writer would, using a fixed section order:
   1. problem
   2. budget
   3. tail behaviour
   4. design
   5. build
   6. test
   7. benchmark against the incumbent, tuned fairly
   8. fit
   9. production notes
   10. FAQ
   11. try it

   Name the company in the title and subtitle. Use examples from each target region.
2. **Showcase repo:**
   - one-command start (docker compose);
   - a realistic simulator;
   - role scripts;
   - a bridge from the incumbent, so it can run alongside what the account already uses.
3. **Benchmark plan for each repo:**
   - the parameters;
   - an incumbent workload (an industry harness such as OpenMessaging Benchmark);
   - a comparison script;
   - an example results CSV;
   - graphs.
4. Note which accounts each use case applies to.

**Output:** N write-up pages and N repos.

**Report:** linked from the Section 04 use-case rows.

---

## Phase 16 · The report (market map)

**Goal:** One interactive page that holds everything, with the same structure for every company.

**Fixed sections** (the visuals adapt to the company's data):

| # | Section | Contents | Fed by |
|---|---|---|---|
| 01 | Usage and adoption | Positive headline on the market; adoption charts with source tooltips | Phase 4 |
| 02 | What users struggle with today, and how the company solves it | Problem bars (volume; colour = solved/partly/not a fit); each row expands to real issues + proof assets | Phases 6 and 14 |
| 03 | Benchmarks and competitors | Benchmark board on the winning dimensions; competitor × industry heatmap | Phases 3 and 5 |
| 04 | Where the company wins, by industry and use case | 2-axis use-case map; use cases grouped by readiness tier; each links to its write-up and code | Phases 7 and 15 |
| 05 | People and community | Combined people list, with type, company, GitHub, LinkedIn, topic | Phase 10 |
| 06 | Use cases and target companies | Account list with filters | Phases 8–11, and 17 |
| 07 | Where to distribute | Channels by family and audience; owned / rented / earned board; events and CFP calendar; problem × channel matrix | Phase 12 |

**Filters in Section 06, in this order:**
- **Row 1:** industry, country, use case.
- **Row 2:** network, signal, priority, people signals.

**Each account row shows, compact up front and expandable for detail:**
- stack, leader (V/P/U chip), pitch, signals;
- people and issues;
- connections;
- pitch kit links.

**Rules:**
- No clutter.
- Explanations sit next to the visual they explain.
- Positive titles.
- Source icons (ⓘ) instead of footnotes.

**Build:**
- The template plus data files go through a build script into one HTML page.
- Every linked page is bundled into the same artifact.
- A hash router opens bundled pages in new tabs.
- Large binaries (PDFs) are linked from GitHub to stay under the file limit.
- Publishing to one URL keeps the share link stable.

---

## Phase 17 · Per-account pitch kits

**Goal:** For each account, something ready to send in a first message: one slide, a technical write-up, and a trial kit the account can run in 15 minutes.

**Pipeline:**
1. **Queue:** all accounts, in priority order (P1, then P2, then P3). The `brief` generator fills a per-account brief from the account's row.
2. **Batches:** three accounts at a time, one agent each. Only the orchestrator publishes.
3. **Agent steps for each account:**
   1. **Research:**
      - read every signal URL in full;
      - search the account's own engineering sources (blog, talks, case studies, job posts, repos);
      - write `RESEARCH.md`, including what couldn't be verified.
   2. **Pick one narrow lane:**
      - beside the account's existing stack, not a migration;
      - backed by the account's own sources, and something the product does today;
      - with a business metric the account cares about.

      If the account is a poor fit, or is a partner rather than a buyer, say so.
   3. **Trial kit:**
      - reuse the closest proven kit's mechanics;
      - personalize everything: names, entities, scale, metric;
      - add a bridge from the account's current system;
      - one-paste setup.
   4. **Test:**
      - CI runs the kit against the real product;
      - pass only after 2–3 green runs on the final code, with no failures since the last change;
      - numbers in the copy must match the CI runs.
   5. **Slide:**
      - one A4 page;
      - headline by the formula in G8;
      - a timeline visual of one event;
      - "what you shared / where it fits / next / underneath" rows;
      - proof stats from the claims register only;
      - a CTA to the kit page.
   6. **Write-up and kit page:**
      - the job, the proposal, the kit, what the account has told us (with sources);
      - architecture, results, a fair comparison plan, the hosting standard line, FAQ, next step.
   7. **Repo folder:** kit, README, CI script, slide PDF, plus a row in the repo's table.
   8. **Report back** without publishing: links, CI runs, `account.json`, doubts.
4. **Orchestrator review:**
   - look at the slide image;
   - scan for leaks (other company names, private-repo wording, wrong hosting, customer claims, numbers that don't match CI);
   - finish (render the PDF and slide view, push), add to the report, publish;
   - log the account in the status file.
5. **Maintenance:**
   - nightly CI over every kit;
   - re-check each account's leader and stack every quarter;
   - when a CI-found pitfall is fixed, add it to the playbook as a numbered rule.

**Output:** for each account, a slide, a kit page, a repo folder, and an entry in the report's kit registry.

---

## Phase 18 · Quality assurance and refresh

**Goal:** Keep the report true over time.

**Actions:**
1. **Claims audit:** every public number traces to `claims.json`, and every standard line is used word for word.
2. **Link audit:** no broken links, and every link opens in a new tab.
3. **Data refresh:**
   - adoption and pain pulls monthly;
   - signals and leaders quarterly;
   - distribution channels quarterly (audience sizes, rules, event dates and CFP deadlines);
   - competitor events on alert.
4. **Regression:**
   - CI nightly;
   - a watch list for flaky kits;
   - fix causes, not symptoms.
5. **Status log:** phase, date, counts, open issues, next step.

---

## Appendix A · Source packs by product type

| Product type | Adoption | Pain | People | Benchmarks | Distribution |
|---|---|---|---|---|---|
| Developer infra / OSS | GitHub API, OSSInsight, package registries (PyPI, npm, crates.io, Maven, Docker Hub) | GitHub issues of the incumbent and competitors, incumbent's JIRA, Stack Overflow, HN Algolia, Reddit, Lobsters, dev.to | Contributors, stargazers, dependents, issue authors, GH Archive | Vendor benchmarks, independent tests, standard harnesses (e.g. OpenMessaging Benchmark) | Dev communities (Reddit, HN, Discord/Slack), Stack Overflow tags, GitHub and ecosystem projects, dev newsletters and podcasts, conferences and CFPs, cloud marketplaces |
| B2B SaaS | G2/Capterra/TrustRadius, web traffic, job posts | Review "dislikes", Reddit, community and support forums | Reviewers' companies, community members, LinkedIn posts | Analyst reports, public comparisons, time-to-value studies | Review sites, app marketplaces, LinkedIn, industry newsletters and podcasts, communities and Slack groups, analysts |
| Data / AI platform | GitHub, Hugging Face, registries, cloud marketplaces | GitHub issues, forums, HN, Reddit, Discord | Model and repo authors, notebook authors | Public leaderboards, vendor and independent evaluations | Hugging Face, Discord, HN, Reddit, AI newsletters and podcasts, cloud marketplaces, conferences |
| Fintech / regulated | Customer counts, regulator filings, app stores | App reviews, forums, regulator complaints | Leaders, compliance heads | Uptime, latency, approval rates, compliance certifications | Trade press, industry associations, regulator events, LinkedIn, analysts |
| Hardware / IoT | Shipments, distributor listings | Forums, Reddit, support communities | Integrators, makers | Spec sheets, independent reviews | Maker forums, distributors, trade shows, YouTube reviewers, integrator networks |

---

## Appendix B · Data model (one row per entity)

| Entity | Fields |
|---|---|
| **company (account)** | name, country, industry, priority, stack, stack_source, leader, leader_conf (V/P/U), pitch, signals[type, text, url, month], usecase_keys[], people[], connections[], kit{slide, page, repo} |
| **use case** | key, name, job, axis_x, axis_y, result (win/contested/lose), tier, industries[] |
| **problem** | name, counts per source, trend, languages, exemplars[url, quote], fit, proof{blog, doc, code, preview, posts} |
| **person** | name, type, company, github, linkedin, x, site, topic, source |
| **benchmark** | system, metric, value, conditions, label, source, date |
| **claim** | text, number, source, date, approved (y/n) |
| **distribution channel** | family, name, url, audience, audience_source, date, region, relevance, holder, rules, disclosure, format, cadence, cost, method, pick, problems[], usecases[] |
