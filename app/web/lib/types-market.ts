/** Shapes of the market pages' endpoints (/v1/market/*). Benchmarks reuse MapData from types-map. */

export type Fit = "solved" | "partly" | "not_fit";
export type Tier = "pitch_now" | "design_partner" | "after_roadmap" | "alongside";
export type UcResult = "win" | "contested" | "lose";
export type TopicStage = "draft" | "ready_for_content" | "content_in_progress" | "in_review" | "ready_to_go_live" | "live";

export type ProductMeta = { product: string | null; axis_x_label: string | null; axis_y_label: string | null };

export type ProblemItem = {
  id: string;
  topic_id: string | null;
  kind: "problem" | "use_case";
  name: string;
  stage: TopicStage | null;
  pain_id: string | null;
  use_case_id: string | null;
  core_message: string | null;
  blog_url: string | null; blog_live: boolean;
  doc_url: string | null; doc_live: boolean;
  code_url: string | null; code_live: boolean;
  preview_url: string | null; brief_url: string | null;
  fit: Fit | null; fit_reason: string | null; our_answer: string | null;
  tier: Tier | null; result: UcResult | null; job: string | null; needs_feature: string | null;
  gh: number; so: number; has_counts: boolean;
  signals_14d: number; last_7d: number; prev_7d: number; rising: boolean;
  threads: number; posts: number; drafts: number;
  summary: string | null; volume_note: string | null; signals_matched: number; from_signals: boolean;
  blog_title: string | null; blog_angle: string | null; repo_name: string | null; repo_idea: string | null; proof: string | null;
  items: number; items_by_source: Record<string, number>; people: number; companies: number;
};

export type SignalExample = { id: string; title: string; url: string; platform: string; found_at: string };

export type Candidate = {
  id: string; tag_id: string; name: string; kind: "problem" | "use_case"; tag_group: string;
  signals_14d: number; last_7d: number; prev_7d: number; phrases: string[]; examples: SignalExample[];
  reason: string | null; status: "open" | "added" | "dismissed"; topic_id: string | null; detected_at: string; updated_at: string;
};

export type ProblemsPayload = ProductMeta & { items: ProblemItem[]; candidates: Candidate[]; checked_at: string | null };

export type ThreadRow = {
  id: string; platform: string; title: string; url: string; place: string | null; opened_on: string | null; last_activity_on: string | null;
  status: "waiting_for_blog" | "to_review" | "changes_needed" | "approved" | "posted" | "skipped"; source: string;
  account_name: string | null; competitor_owned: boolean; why_it_fits: string | null; draft_preview: string | null; comment_url: string | null;
};

export type ProblemDetail = ProblemItem & ProductMeta & {
  pain?: {
    fit: Fit; fit_reason: string | null; volume_note: string | null; our_answer: string | null; proof: string | null; where_to_engage: string | null;
    exemplars: { url: string; title: string | null; date: string | null; source: string | null; author: string | null }[];
    counts: { source: string; year: number; count: number }[];
  } | null;
  use_case?: {
    key: string; job: string | null; result: UcResult; tier: Tier; axis_x_text: string | null; axis_y_text: string | null; budget_source: string | null;
    includes: string[]; needs_feature: string | null; industries: string[]; accounts: { id: string; name: string }[];
  } | null;
  signals: { id: string; title: string; url: string; platform: string; found_at: string; posted_at: string | null; status: string; author_handle: string | null; matched_phrase: string | null }[];
  threads: ThreadRow[];
  post_list: { id: string; title: string; platform: string; asset_type: string; status: string; links_to: string | null; live_url: string | null; updated_at: string; card: string }[];
  candidate?: Candidate | null;
  channels: { card: string; label: string; platform: string; enabled: boolean }[];
  company_list: { id: string; name: string; priority: number | null; why_now: string | null }[];
  people_list: { id: string; full_name: string; title: string | null; company_name: string | null; role_kind: string | null }[];
};

export type RoleKind = "champion" | "advocate" | "buyer" | "user";

export type PersonType = "builder" | "contributor" | "engineer" | "alumni" | "voice" | "leader";

export type PersonDraft = { id: string; channel: string; subject: string | null; body: string; reason: string | null; status: string; created_at?: string };

export type MarketPerson = {
  id: string; full_name: string; title: string | null; company_name: string | null; person_type: PersonType;
  what_they_did: string | null; what_they_did_url: string | null; first_step: string | null; contact_first: boolean;
  github_login: string | null; location: string | null; followers: number | null;
  linkedin_url: string | null; linkedin_mark: "self" | "probable" | "search" | null; linkedin_search?: string;
  x_handle: string | null; bluesky: string | null; site: string | null;
  target_account_id: string | null; target_account: string | null;
  role_kind: RoleKind | null; why_them: string | null; opener: string | null; bio: string | null; team: string | null;
  seniority: number | null; profiles: { kind: string; url: string; label: string }[]; lead_source: string | null; enriched_at: string | null;
  signals: number; latest_signal: { title: string; url: string; platform: string; at: string } | null;
  contacted_at: string | null; contacted_by: string | null; has_email: boolean; warm: boolean;
  draft: PersonDraft | null;
};

export type PeoplePayload = ProductMeta & { people: MarketPerson[] };

export type ChannelStatus = "suggested" | "in_progress" | "listed" | "skipped";

export type DistChannel = {
  id: string; family: string; listing_kind: string | null; name: string; url: string | null;
  audience_size: number | null; audience_text: string | null; region: string | null; relevance: "H" | "M" | "L" | null;
  held_by: "neutral" | "competitor" | "us" | null; held_by_competitor: string | null; rules_text: string | null; disclosure_required: boolean | null;
  best_format: string | null; cadence: string | null; cost_note: string | null; publish_method: string | null; pick: "own" | "rent" | "earn" | "none";
  competitors_listed: string[]; listing_evidence: { competitor: string; url: string }[]; listing_url: string | null; action: string | null;
  status: ChannelStatus; listed_url: string | null; status_changed_at: string | null; updated_at: string;
};

export type DistributionPayload = ProductMeta & {
  channels: DistChannel[];
  competitors: string[];
  run: { status: string; error: string | null; gaps: string | null; started_at: string | null; finished_at: string | null } | null;
};
