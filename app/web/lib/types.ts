export type Platform =
  | "x" | "linkedin" | "reddit" | "hacker_news" | "stack_overflow" | "github" | "devto"
  | "hashnode" | "youtube" | "rss" | "luma" | "web" | "email";

export type Relevance = "high" | "medium" | "low";
export type SignalStatus = "new" | "drafted" | "engaged" | "skipped";
export type TagGroup = "us" | "pain" | "switching" | "use_case" | "tech" | "moment";
export type Stage = "to_reach" | "reached" | "replied" | "meeting" | "not_now";
export type PostStatus = "idea" | "draft" | "in_review" | "changes_needed" | "ready" | "scheduled" | "published" | "failed";
export type MessageChannel =
  | "email" | "linkedin_note" | "linkedin_comment" | "x_reply" | "reddit_comment" | "hn_comment"
  | "so_answer" | "github_comment" | "devto_comment" | "youtube_comment";

export type Workspace = {
  id: string;
  name: string;
  slug: string;
  website_url?: string | null;
  onboarded_at: string | null;
  edition?: string;
  role: string;
};

export type Me = {
  user: { id: string; email: string; name: string | null; avatar_url: string | null };
  workspaces: Workspace[];
};

export type SignalTag = { id: string; name: string; group: TagGroup; phrase: string | null; honest_only: boolean };

export type SignalDraft = { id: string; body: string; status: string; channel: string; created_via: string };

export type Signal = {
  id: string;
  kind: string;
  platform: Platform;
  title: string;
  excerpt: string | null;
  link: string | null;
  author_name: string | null;
  author_followers: number | null;
  engagement_text: string | null;
  posted_at: string | null;
  found_at: string;
  relevance: Relevance;
  why: string | null;
  suggested_action: string | null;
  status: SignalStatus;
  engaged_on: string | null;
  expires_at: string | null;
  account_id: string | null;
  account_name: string | null;
  tags: SignalTag[];
  draft: SignalDraft | null;
};

export type SignalList = { items: Signal[]; counts: { platform: Platform; status: SignalStatus; n: number }[] };

export type TodaySignal = {
  id: string; platform: Platform; title: string; link: string | null; relevance: Relevance;
  suggested_action: string | null; why: string | null; engagement_text: string | null; found_at: string;
  status: SignalStatus; expires_at: string | null; draft: string | null; draft_id: string | null;
};

export type Today = {
  workspace: { name: string; onboarded_at: string | null; generation_mode: string };
  stats: { new_signals: number; engaged_7d: number; impressions: number; d_impressions: number; scheduled: number; ready: number; in_review: number };
  last_run: { started_at: string; finished_at: string | null; kept: number | null; candidates: number | null; failed_sources: { platform: Platform; error: string | null }[] } | null;
  signals: TodaySignal[];
  posts_review: { id: string; title: string; platform: Platform; status: PostStatus; gate: string; is_clear: boolean; publish_at: string | null }[];
  failed_posts: { id: string; title: string; platform: Platform; notes: string | null }[];
  accounts: { id: string; name: string; domain: string | null; stage: Stage; next_step: string | null; priority: number | null; latest_signal: string | null }[];
  outreach: { id: string; channel: MessageChannel; subject: string | null; body: string; recommended_reason: string | null; account_name: string; account_id: string }[];
};

export type Tag = {
  id: string; name: string; group: TagGroup; priority: Relevance; honest_only: boolean; active: boolean;
  asset_id: string | null; phrases: string[]; excludes: string[]; platforms: Platform[]; signals: number;
};

export type WatchTarget = {
  id: string; platform: Platform; url_or_handle: string; kind: "own" | "competitor" | "account" | "creator";
  active: boolean; competitor_id: string | null; competitor_name: string | null;
};

export type SignalRun = {
  id: string; started_at: string; finished_at: string | null; status: string; tags_searched: number | null;
  phrases_searched: number | null; candidates: number | null; kept: number | null; rejected: number | null;
  sources: { platform: Platform; status: "ok" | "failed" | "skipped"; error?: string | null; candidates?: number | null; kept?: number | null; [k: string]: unknown }[];
};

export type AccountRow = {
  id: string; name: string; domain: string | null; country: string | null; industry: string | null; priority: number | null;
  stage: Stage; pitch: string | null; next_step: string | null; next_step_due: string | null; last_touch_at: string | null;
  origin: string; signals_30d: number; people: number;
  network?: number; network_by?: { user_id: string; name: string | null; n: number }[];
};

export type Person = {
  id: string; full_name: string; title: string | null; email: string | null; email_status: string | null;
  linkedin_url: string | null; github_login: string | null; x_handle: string | null; person_type: string | null;
  leader_conf: string | null; warm: boolean;
  company_name?: string | null; account_id?: string | null; target_account_id?: string | null; target_account_name?: string | null;
  what_they_did?: string | null; what_they_did_url?: string | null; first_step?: string | null; contact_first?: boolean;
  linkedin_mark?: "self" | "probable" | "search" | null; bluesky?: string | null; site?: string | null; lead_source?: string | null;
  location?: string | null; seniority?: number | null; is_technical?: boolean | null;
};

export type Activity = { id: string; type: string; occurred_at: string; summary: string | null; url: string | null; ref_table: string | null; ref_id: string | null };

export type Message = {
  id: string; purpose: string; channel: MessageChannel; subject: string | null; body: string; status: string;
  recommended_reason: string | null; person_id: string | null; sent_at: string | null; created_at: string;
};

export type AccountDetail = AccountRow & {
  ai_summary: string | null; stack_text: string | null;
  people: Person[]; timeline: Activity[];
  signals: { id: string; platform: Platform; title: string; link: string | null; relevance: Relevance; status: SignalStatus; found_at: string }[];
  messages: Message[]; use_cases: { key: string; name: string }[];
  problems?: { id: string; key: string; name: string; fit: string }[];
  [k: string]: unknown;
};

export type Composed = {
  id: string; channel: MessageChannel; reason: string; person_id: string | null; subject: string; body: string; signal_ids_used: string[];
};

export type Post = {
  id: string; title: string; platform: Platform; asset_type: string; status: PostStatus; body: string;
  target: string | null; canonical_url: string | null; due_date: string | null; publish_at: string | null;
  published_at: string | null; live_url: string | null; notes: string | null; source_kind: string | null;
  source_ref_id: string | null; created_via: string | null; gate_asset_id: string | null; gate_asset_title: string | null;
  gate: string; is_clear: boolean; updated_at: string;
  metrics: { impressions: number; reactions: number; comments: number } | null;
  reviews: { decision: string; comment: string | null; at: string }[];
};

export type Asset = { id: string; kind: "blog" | "doc" | "repo" | "video" | "page"; title: string; url: string | null; is_live: boolean; live_checked_at: string | null; waiting_posts: number };

export type Analytics = {
  daily: { date: string; platform: Platform; live_posts: number; impressions: number; reactions: number; comments: number; d_impressions: number; d_reactions: number }[];
  top_posts: { id: string; title: string; platform: Platform; live_url: string | null; impressions: number | null; reactions: number | null }[];
  digests: { kind: string; date: string; status: string; text: string }[];
};

export type MarketMap = {
  run: { id: string; status: string; started_at: string | null; finished_at: string | null; phases: { phase: string; no: number; status: string; error: string | null; gaps: string | null; counts: Record<string, number> | null }[] } | null;
  profile: { category: string | null; one_liner: string | null; product_type: string | null; regions: string[] | null } | null;
  claims: { text: string; number: string | null; url: string | null; label: string | null }[];
  standard_lines: { topic: string; text: string }[];
  competitors: { id: string; name: string; domain: string | null; group: "incumbent" | "direct" | "cloud" | "adjacent"; summary: string | null; pricing_model: string | null; strengths: string | null; weaknesses: string | null; where_we_win: string | null; where_we_lose: string | null; landmines: string | null }[];
  pains: { id: string; key: string; name: string; fit: "solved" | "partly" | "not_fit"; fit_reason: string | null; our_answer: string | null; where_to_engage: string | null; exemplars: { url: string; quote: string | null }[]; live_signals: number }[];
  use_cases: { id: string; key: string; name: string; job: string | null; result: string; tier: string; industries: string[]; accounts: number }[];
  channels: { id: string; family: string; name: string; url: string | null; audience_size: number | null; region: string | null; relevance: string | null; held_by: string | null; rules_text: string | null; disclosure_required: boolean | null; best_format: string | null; cadence: string | null; cost_note: string | null; publish_method: string | null; pick: "own" | "rent" | "earn" | "none" }[];
  accounts: { id: string; name: string; domain: string | null; country: string | null; industry: string | null; priority: number | null; stack_text: string | null; pitch: string | null; signals: number }[];
};

export type Settings = {
  id: string; name: string; slug: string; website_url: string | null; domain: string | null; timezone: string;
  edition: string; model_mode: "economy" | "quality"; generation_mode: "warmgraph" | "my_claude";
  active_model?: { provider: string | null; model: string | null; byok: boolean; open_source: boolean; claude_connected: boolean };
  category: string | null; one_liner: string | null; product_type: string | null; regions: string[] | null;
  schedules: { job: string; cron: string; timezone: string; enabled: boolean }[];
  approvals: { action: string; auto_approve: boolean }[];
  traction: { platform: Platform; min_score: number; min_comments: number; min_views: number; unanswered_only: boolean }[];
  members: { email: string; name: string | null; role: string }[];
};

export type PlaybookRule = { id: string; section: string; platform: Platform | null; position: number; rule: string; good_example: string | null; bad_example: string | null; origin: string; active: boolean };

export type Connection = { id: string; provider: string; label: string | null; external_account_id: string | null; status: string; is_byok: boolean; last_ok_at: string | null; last_error: string | null; created_at: string };

export type ApiKey = { id: string; name: string; scopes: string[]; last_used_at: string | null; revoked_at: string | null; created_at: string };

export type Usage = { days: number; total_usd: number; by_task: { task: string; model: string; calls: number; input_tokens: number; output_tokens: number; cost_usd: number; byok: boolean }[] };
