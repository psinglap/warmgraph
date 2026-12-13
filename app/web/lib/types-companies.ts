import type { AccountRow, Platform, Relevance, SignalStatus } from "./types";

/** Companies page source filter -> crm.accounts.origin (manual covers manual, gmail and network). */
export type CompanySource = "all" | "map" | "signal" | "event" | "manual";
export type SourceCounts = Record<CompanySource, number>;

export type LatestSignal = {
  id: string; platform: Platform; signal_type: string | null; title: string; link: string | null; at: string;
  author: string | null; tag: string | null;
};

export type PersonBrief = {
  id: string; full_name: string; title: string | null; github_login: string | null; linkedin_url: string | null;
  x_handle: string | null; site: string | null; what_they_did: string | null; what_they_did_url: string | null; lead_source: string | null;
};

export type Enrichment = {
  why_now: string | null; fit_score: number | null; hq: string | null; employee_range: string | null; funding_stage: string | null;
  tech_stack: string[]; moving_off: string | null; enriched_at: string | null;
};

export type CompanyRow = AccountRow & Enrichment & { latest_signal: LatestSignal | null; people_top: PersonBrief[]; problems: { id: string; name: string }[] };

/** One signal on a company page, with its matched tags and the person behind it. */
export type CompanySignal = {
  id: string; platform: Platform; signal_type: string | null; kind: string; title: string; excerpt: string | null; link: string | null;
  relevance: Relevance; status: SignalStatus; found_at: string; posted_at: string | null; why: string | null; engagement_text: string | null;
  author: string | null; person_id: string | null; person_name: string | null; person_github: string | null;
  person_linkedin: string | null; person_x: string | null;
  tags: { tag: string; phrase: string | null }[];
};

export type PersonSignal = { id: string; platform: Platform; title: string; link: string | null; at: string };
