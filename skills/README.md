# GTM skills

General, customer-agnostic skills. Each one will later become a callable tool. Customer inputs live in a separate profile (profile-<customer>/profile.md).

| # | Skill | What it does |
|---|---|---|
| 00 | `customer-profile` | Turns a company URL into the customer profile every other skill reads. |
| 00b | `brand-context` | Keeps the brand file every writing and design skill reads first: names, narrative, voice, logos, colours, fonts. |
| 01 | `market-adoption` | Shows the category is growing and where the product stands (repos, downloads, communities). |
| 02 | `developer-problems` | Finds the top problems engineers report in the category, with counts, example issues and the proof row. |
| 03 | `benchmarks-competitors` | Compares the product with competitors on public and own benchmarks. |
| 04 | `usecase-map` | Maps use cases by requirement (latency, retention) and fit (now vs roadmap). |
| 05 | `usecase-solutions` | Builds the 'How <product> solves these use cases' panel per use case (and 'what it takes on next' for roadmap ones). |
| 06 | `active-people` | Lists people around the product and category, with relationship and first step. |
| 07 | `target-companies` | Lists target companies per use case, with stack, leader, public signal and pitch. |
| 08 | `public-signals` | Watches target companies and people for news, hiring, talks and launches. |
| 09 | `problem-signals` | Watches new issues, questions and threads about the category's problems. |
| 10 | `relationships` | Tracks who knows whom, warm intros and outreach state in the CRM. |
| 11 | `one-slide-pitch` | One A4 slide per account, in the account's own words. |
| 12 | `trial-kit` | A runnable, CI-tested kit per account. |
| 13 | `github-usecase` | Use-case test repo: layout, results, README, PR, move to public at go-live. |
| 14 | `blog-writer` | Use-case blog written from measured results. |
| 15 | `why-it-matters` | Brief: how often the problem comes up, what we measured, how it compares. |
| 16 | `post-linkedin` | LinkedIn post from a fact sheet. |
| 17 | `post-reddit` | Reddit post from a fact sheet. |
| 18 | `post-x` | X post or thread from a fact sheet. |
| 19 | `post-hackernews` | Hacker News submission or comment. |
| 20 | `post-stackoverflow` | Stack Overflow answer (help first, never promo). |
| 21 | `post-devto` | dev.to cross-post of a blog. |
| 22 | `post-youtube` | YouTube video description and metadata. |
| 23 | `problem-threads` | Groups the public threads behind each problem/use case on its page, with help-first comment drafts that use its current blog and code links. |

Where rules go: a correction true for any customer goes in the skill here; a customer-specific one goes in that customer's profile (profile-<customer>/profile.md).

The only input to every skill is the customer profile (profile-<customer>/profile.md, generated from the company URL). Each skill finds the rest live from the internet. Each skill keeps its visual format in `format/` (layout description, templates and data shape).

Worked examples are not included. Write your own worked example in `examples/<customer>.md` (not included): input → what was found → output → decisions. Copy the method and format, never the values.

Approval gates: anything that goes live outside (website, social posts, emails, CRM writes, public repos) needs the owner's approval. The internal review page (e.g. the market map) is where the owner reviews, so skills update it directly.
