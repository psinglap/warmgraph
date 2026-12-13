/** Shape of GET /v1/map: the market map in the GTM skills' order (profile, 01–07, distribution, method). */

export type FactLabel = "V" | "VENDOR" | "INDEP" | "COMPETITOR_RUN" | "UNVERIFIED";

export type MapPhaseRun = {
  phase: string;
  no: number;
  status: string;
  error: string | null;
  gaps: string | null;
  counts: { saved?: number; api_calls?: number; headline?: string; subtitle?: string } | null;
  searches: number | null;
  started_at: string | null;
  finished_at: string | null;
  raw_pulls: number;
};

export type MapRun = { id: string; status: string; started_at: string | null; finished_at: string | null; phases: MapPhaseRun[] } | null;

export type MapProfile = {
  company_name: string;
  website_url: string | null;
  product_name: string | null;
  category: string | null;
  one_liner: string | null;
  product_type: string | null;
  regions: string[] | null;
  open_source_relation: string | null;
  strong_today: string[] | null;
  missing: string[] | null;
  voice: string | null;
  own_repos: string[] | null;
  own_benchmarks: string[] | null;
  axis_x_label: string | null;
  axis_y_label: string | null;
} | null;

export type Claim = {
  id: string;
  text: string;
  number: string | null;
  approved: boolean;
  approved_at: string | null;
  approved_by: string | null;
  url: string | null;
  label: FactLabel | null;
  published_on: string | null;
};

export type Anchor = { id: string; value: string; label: string; note: string | null; url: string | null; source_label: FactLabel | null; published_on: string | null; retrieved_at: string | null };

export type AdoptionRow = {
  subject: string;
  metric: "github_stars" | "github_forks" | "stars_growth_12m_pct" | "stars_series" | "downloads_30d" | string;
  value: number;
  period_start: string | null;
  period_end: string | null;
  own: boolean;
  note: string | null;
  url: string | null;
  pulled_at: string;
  competitor: string | null;
  competitor_group: string | null;
};

export type Competitor = {
  id: string; name: string; domain: string | null; group: "incumbent" | "direct" | "cloud" | "adjacent"; summary: string | null; pricing_model: string | null;
  strengths: string | null; weaknesses: string | null; where_we_win: string | null; where_we_lose: string | null; landmines: string | null;
};

export type DecisionMetric = { id: string; name: string; unit: string | null; better: "higher" | "lower"; is_winning_dimension: boolean };

export type Benchmark = {
  id: string; metric_id: string; vendor: string; competitor_id: string | null; own: boolean; value_low: number | null; value_high: number | null;
  unit: string | null; conditions: string | null; hardware: string | null; label: FactLabel; url: string | null; published_on: string | null;
};

export type Tile = { id: string; value: string; metric: string; comparison: string | null; traceable: boolean; url: string | null; source_label: FactLabel | null; published_on: string | null };

export type Attribute = { competitor_id: string | null; attribute: string; value: string; rating: "strength" | "tradeoff" | "gap" };

export type Heat = { competitor_id: string; competitor: string; industry: string; level: "H" | "M" | "L"; logo_count: number | null; region: string | null };

export type TopicLinks = {
  blog_url: string | null; blog_live: boolean; doc_url: string | null; doc_live: boolean; code_url: string | null; code_live: boolean;
  preview_url: string | null; brief_url: string | null; title?: string | null;
} | null;

export type Pain = {
  id: string; key: string; name: string; fit: "solved" | "partly" | "not_fit"; fit_reason: string | null; volume_note: string | null;
  our_answer: string | null; proof: string | null; where_to_engage: string | null;
  exemplars: { url: string; title: string | null; date: string | null; source: string | null }[];
  counts: { source: string; year: number; count: number }[];
  live_signals: number;
  topic: TopicLinks;
};

export type UseCase = {
  id: string; key: string; name: string; job: string | null; result: "win" | "contested" | "lose"; tier: "pitch_now" | "design_partner" | "after_roadmap" | "alongside";
  axis_x: number | null; axis_y: number | null; axis_x_text: string | null; axis_y_text: string | null; budget_source: string | null;
  includes: string[]; needs_feature: string | null; industries: string[]; accounts: number; topic: TopicLinks;
};

export type MapPerson = {
  id: string; full_name: string; title: string | null; company_name: string | null;
  person_type: "builder" | "contributor" | "engineer" | "alumni" | "voice";
  what_they_did: string | null; what_they_did_url: string | null; first_step: string | null; contact_first: boolean;
  github_login: string | null; location: string | null; followers: number | null;
  linkedin_url: string | null; linkedin_mark: "self" | "probable" | "search" | null; linkedin_search?: string;
  x_handle: string | null; bluesky: string | null; site: string | null;
  target_account_id: string | null; target_account: string | null;
};

export type Channel = {
  id: string; family: string; name: string; url: string | null; audience_size: number | null; region: string | null; relevance: string | null;
  held_by: "neutral" | "competitor" | "us" | null; rules_text: string | null; disclosure_required: boolean | null; best_format: string | null;
  cadence: string | null; cost_note: string | null; publish_method: string | null; pick: "own" | "rent" | "earn" | "none";
};

export type TargetAccount = {
  id: string; name: string; domain: string | null; country: string | null; industry: string | null; priority: number | null;
  stack_text: string | null; stack_url: string | null; pitch: string | null; workload: string | null;
  slide_url: string | null; kit_url: string | null; repo_url: string | null;
  leader: { name: string; title: string | null; conf: "V" | "P" | "U" | null } | null;
  use_case_keys: string[];
  signals: { type: string; text: string; url: string; month: string | null }[];
  people: { id: string; name: string; type: string; did: string | null; url: string | null; first_step: string | null; login: string | null }[];
  network: { member: string; count: number }[];
};

export type MapData = {
  run: MapRun;
  headlines: Record<string, { headline?: string; subtitle?: string }>;
  profile: MapProfile;
  claims: Claim[];
  standard_lines: { topic: string; text: string }[];
  listening?: Listening;
  anchors: Anchor[];
  adoption: AdoptionRow[];
  competitors: Competitor[];
  decision_metrics: DecisionMetric[];
  benchmarks: Benchmark[];
  tiles: Tile[];
  to_run?: { id: string; name: string; metric: string | null; versus: string[]; why: string | null; how: string | null }[];
  attributes: Attribute[];
  heat: Heat[];
  pains: Pain[];
  use_cases: UseCase[];
  people: MapPerson[];
  channels: Channel[];
  accounts: TargetAccount[];
};

export type ListeningTopic = { id: string; name: string; group: "topic" | "us" | "switching"; active: boolean; phrases: string[]; signals: number };
export type Listening = { topics: ListeningTopic[]; platform_topics: { platform: string; topic: string }[]; category_terms: string[] };
