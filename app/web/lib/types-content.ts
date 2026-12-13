import type { Platform, Post } from "./types";

export type CardKey = "blog" | "docs" | "github" | "x" | "linkedin" | "reddit" | "hacker_news" | "stack_overflow" | "devto" | "youtube";
export type PublishMethod = "auto" | "one_click" | "manual" | "website";
export type LinksTo = "blog" | "doc" | "code";
export type PostType = "text" | "image" | "carousel" | "video" | "link_preview";
export type TopicStage = "draft" | "ready_for_content" | "content_in_progress" | "in_review" | "ready_to_go_live" | "live";
export type ThreadStatus = "waiting_for_blog" | "to_review" | "changes_needed" | "approved" | "posted" | "skipped";

export type PlatformCard = {
  card: CardKey; label: string; platform: Platform; enabled: boolean; publish_method: PublishMethod; position: number;
  posts: number; drafts: number; in_pipeline: number; in_review: number; published: number; failed: number; waiting_on_links: number;
  reach: number; reactions: number; comments: number; shares: number; clicks: number;
  next_due: string | null; next_scheduled: string | null;
};

export type FactRow = { id?: string; claim: string; source: string; used?: boolean };
export type HookOption =
  | { kind: "hook" | "title"; text: string; chars: number; recommended: boolean; why?: string }
  | { kind: "variant"; label: string; body: string; first_comment: string }
  | { kind: "post_now"; label: string; url: string | null };

export type PostMetrics = {
  date: string; impressions: number; reactions: number; comments: number; shares: number; clicks: number; views: number;
  stars: number | null; forks: number | null;
};

export type HubPost = Omit<Post, "metrics"> & {
  card: CardKey | string;
  topic_id: string | null; topic_title: string | null; topic_kind: "problem" | "use_case" | null;
  links_to: LinksTo | null; why: string | null; post_type: PostType | null; post_link: string | null;
  publish_method: PublishMethod | null; method: PublishMethod | null;
  owner_user_id: string | null; reviewer_user_id: string | null; social_identity_id: string | null; social_handle: string | null;
  series_id: string | null; series_name: string | null; image_alt: string | null;
  link_ok: boolean | null; link_status: number | null; link_checked_at: string | null; link_live: boolean | null;
  approved_at: string | null; fact_sheet: FactRow[]; hooks: HookOption[]; post_now_url: string | null;
  metrics: PostMetrics | null;
  check?: { issues: string[]; counts: Record<string, unknown> };
};

export type TopicLinks = {
  blog_url: string | null; blog_live: boolean; doc_url: string | null; doc_live: boolean; code_url: string | null; code_live: boolean;
};

export type Topic = TopicLinks & {
  id: string; kind: "problem" | "use_case"; title: string; stage: TopicStage; core_message: string | null;
  pain_id: string | null; use_case_id: string | null; preview_url: string | null; brief_url: string | null;
  owner_user_id: string | null; position: number; links_checked_at: string | null; updated_at: string;
  fit: string | null; fit_note: string | null; threads: number; threads_to_review: number; posts: number; posts_live: number;
  channels: Platform[];
};

export type ThreadTopic = TopicLinks & { id: string; title: string; kind: string; stage: TopicStage };

export type Thread = {
  id: string; platform: Platform; title: string; url: string; place: string | null; opened_on: string | null;
  last_activity_on: string | null; status: ThreadStatus; source: "backfill" | "live_signal" | "weekly_search";
  signal_id: string | null; account_id: string | null; account_name: string | null; competitor_owned: boolean;
  why_it_fits: string | null; draft_comment: string | null; comment_url: string | null; updated_at: string;
  topics: ThreadTopic[]; draft_preview: string | null; open_markers: string[];
};

export type TopicDetail = Topic & {
  thread_list: Thread[];
  post_list: { id: string; title: string; platform: Platform; status: string; links_to: LinksTo | null; post_link: string | null; live_url: string | null; due_date: string | null; publish_at: string | null }[];
};

export type HubMeta = {
  series: { id: string; name: string }[];
  identities: { id: string; platform: Platform; handle: string; display_name: string | null }[];
  members: { id: string; name: string }[];
  topics: (TopicLinks & { id: string; kind: "problem" | "use_case"; title: string; stage: TopicStage })[];
};

export type { PlaybookRule } from "./types";

/** /v1/hub/platforms/{card}/dashboard: one channel's page. */
export type ChannelSummary = PlatformCard & { views: number; stars: number; forks: number };
export type ChannelDay = {
  date: string; impressions: number; reactions: number; comments: number; shares: number; clicks: number;
  views: number; stars: number; forks: number; published: number;
};
export type ChannelTopic = TopicLinks & { id: string; kind: "problem" | "use_case"; title: string; stage: TopicStage; posts: number };
export type ChannelDashboard = {
  card: ChannelSummary; series: ChannelDay[];
  identities: { id: string; platform: Platform; handle: string; display_name: string | null; auto_publish: boolean }[];
  rules: { id: string; rule: string; section: string }[];
  topics: ChannelTopic[]; posts: HubPost[]; waiting: HubPost[];
};

/** /v1/hub/needs-you: the content hub's to-do list. */
export type NeedsYouPost = {
  id: string; title: string; platform: Platform; status: string; card: CardKey; due_date: string | null; publish_at: string | null;
  gate: string; is_clear: boolean; topic_title: string | null; updated_at: string;
};
export type NeedsYou = {
  in_review: NeedsYouPost[]; waiting: NeedsYouPost[];
  threads: { id: string; platform: Platform; title: string; url: string; status: ThreadStatus; last_activity_on: string | null; topic_title: string | null }[];
};
