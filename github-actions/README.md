# GitHub Actions version (no Claude plan needed)

The same daily jobs as the Claude routines, as a plain Python script on a GitHub Actions schedule. Use it when you
want the boards kept up to date without spending anyone's Claude plan, or when the routines should not depend on one
person's account. It does the mechanical parts (stats, engagement log, digest previews, posting approved cards);
finding signals and drafting replies stay with the [Claude routines](../claude-routines/).

| Job | When (edit the UTC crons) | What it does |
|---|---|---|
| `stats` | daily, morning | Refreshes Reddit, dev.to / Hashnode, Hacker News, Stack Overflow, GitHub (stars, forks via the public API) and GA4 (your website) numbers on the Channel Posts cards. Writes the 📈 Engagement Log. Writes the **Daily engagement** and **Due today** previews to 💬 Slack digest preview. |
| `post` | 3× a day | Publishes only cards with Status = *Ready to go live* **and** Go-live gate starting with ✅, for Reddit and dev.to / Hashnode. Writes back Live URL and sets Published, or Failed with the reason. Max 3 per platform per run. |
| `live` | evening | Writes the **Live today** preview. |

LinkedIn, X and YouTube posting and stats are left to a scheduler tool that reads Notion (their APIs need paid or
approved developer access). Nothing is sent to Slack: every digest is written to the Notion preview database.

## Setup

1. Copy this folder (with its `.github/workflows/hub.yml`) into a **new repo of your own**. Workflows only run from
   the repo root, so they do nothing while they sit inside the Warmgraph repo.
2. Repo **secret** `COMPOSIO_API_KEY`: from your Composio dashboard → Settings → API keys. In the same Composio
   account, connect Notion (share the duplicated template with the integration), Reddit, dev.to, Hashnode and
   Google Analytics.
3. Repo **variables**:

   | Variable | Example | Needed for |
   |---|---|---|
   | `NOTION_CHANNEL_POSTS_DB` | 32-character id of your Channel Posts database | all jobs |
   | `NOTION_ENGAGEMENT_LOG_DB` | id of 📈 Engagement Log | `stats` |
   | `NOTION_DIGEST_PREVIEW_DB` | id of 💬 Slack digest preview | `stats`, `live` |
   | `TIMEZONE` | `Europe/London` | dates in digests |
   | `GITHUB_ORG` | `your-org` | repo stars and forks (optional) |
   | `WEBSITE_DOMAIN` | `example.com` | website stats (optional) |
   | `GA4_PROPERTY` | `properties/123456789` | website stats (optional) |
   | `DEVTO_TAGS` | `opensource,python` | dev.to posts (max 4) |
   | `SLACK_CHANNEL` | `#content` | shown in previews |

4. Actions → *Content Hub automation* → **Run workflow** → job `stats`, dry_run `1`. It prints every write instead
   of making it. Run it with dry_run `0` once the output looks right.

## Run locally

```bash
export COMPOSIO_API_KEY=... NOTION_CHANNEL_POSTS_DB=... NOTION_ENGAGEMENT_LOG_DB=... NOTION_DIGEST_PREVIEW_DB=...
DRY_RUN=1 python hub.py stats
```

Standard library only: no `pip install` needed.
