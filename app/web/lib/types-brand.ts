/** Brand context (00b), customer profile (00) and warm network (10) types. */

export type BrandTerm = { id: string; term: string; note: string | null };
export type ColorRole = "primary" | "accent" | "status" | "neutral";
export type BrandColor = { id: string; role: ColorRole; name: string; light: string; dark: string; position: number };
export type BrandAsset = { id: string; kind?: "logo_light" | "logo_dark"; name: string | null; url: string | null; value: string | null };
export type BrandChange = { id: string; change_text: string; at: string; changed_by: string | null };

export type Brand = {
  narrative: string | null;
  voice: string | null;
  voice_good: string | null;
  voice_bad: string | null;
  logo_rules: string | null;
  image_style: string | null;
  sources: string | null;
  updated_at: string | null;
  product_name: string | null;
  names: BrandTerm[];
  avoid: BrandTerm[];
  colors: BrandColor[];
  logos: BrandAsset[];
  fonts: BrandAsset[];
  changes: BrandChange[];
};

export type BrandDraft = {
  product_name: string;
  names: { say: string; dont: string }[];
  narrative: string;
  voice: string;
  colors: { role: ColorRole; name: string; light: string; dark: string }[];
  fonts: { name: string; use: string }[];
};

export type BrandSuggestion = {
  draft: BrandDraft;
  palette: { hex: string; count: number; var: string | null }[];
  fonts_found: string[];
  used_model: boolean;
  source: string;
};

export type Profile = {
  website_url: string | null;
  product_name: string | null;
  open_source_relation: string | null;
  category: string | null;
  one_liner: string | null;
  product_type: string | null;
  voice: string | null;
  strong_today: string[];
  missing: string[];
  own_repos: string[];
  own_benchmarks: string[];
  regions: string[];
  standard_lines: { id?: string; topic: string; text: string }[];
};

export type NetworkPerson = {
  person_id: string;
  full_name: string;
  title: string | null;
  linkedin_url: string | null;
  seniority: number | null;
  technical: boolean;
  known_by: { user_id: string; name: string | null; initials: string }[];
  several: boolean;
};

export type NetworkMember = { user_id: string; name: string | null; initials: string; connections: number; last_import: string | null };

export type NetworkSummary = {
  members: NetworkMember[];
  accounts: {
    account_id: string;
    name: string;
    priority: number | null;
    total: number;
    per_member: { user_id: string; initials: string; n: number }[];
    top: NetworkPerson[];
  }[];
  no_path: { id: string; name: string; priority: number | null }[];
  known_to_several: number;
  to_review: number;
};

export type NetworkMatch = {
  id: string;
  status: "pending" | "confirmed" | "rejected";
  company_listed: string | null;
  matched_on: string;
  exact: boolean;
  account_id: string;
  account_name: string;
  person_id: string;
  full_name: string;
  title: string | null;
  linkedin_url: string | null;
  known_by: string[] | null;
  flags: string[];
};

export type NetworkImportResult = {
  rows: number;
  kept: number;
  dropped_no_company: number;
  dropped_no_link: number;
  duplicates: number;
  people_new: number;
  people_updated: number;
  matched: number;
  to_review: number;
};

export type NetworkImport = { id: string; rows: number | null; matched: number; imported_at: string; source: string; member_name: string | null; mine: boolean };

export const PERSON_TYPES: { key: string; label: string }[] = [
  { key: "builder", label: "Builds on the product" },
  { key: "contributor", label: "Contributor" },
  { key: "engineer", label: "Engineer at a target" },
  { key: "alumni", label: "Alum, can refer" },
  { key: "voice", label: "Voice" },
  { key: "leader", label: "Leader" },
  { key: "attendee", label: "Event attendee" },
];

export const personTypeLabel = (k: string | null | undefined) => PERSON_TYPES.find((t) => t.key === k)?.label ?? k ?? "";

export const SENIORITY_LABEL: Record<number, string> = { 1: "C-level", 2: "VP / Head", 3: "Director", 4: "Principal / Lead" };
