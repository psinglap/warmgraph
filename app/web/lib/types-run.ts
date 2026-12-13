/** Live run: GET /v1/run/latest, POST /v1/run, GET /v1/run/menu. */

export type AgentStatus = "waiting" | "running" | "done" | "failed" | "skipped";
export type RunStatus = "queued" | "running" | "done" | "failed";

export type RunItem = {
  id: string;
  /** "Problem", "Signal · Reddit", "Draft · LinkedIn page", ... */
  kind: string;
  title: string;
  meta: string | null;
  /** In-app path to act on the item. */
  href: string;
  at: string | null;
};

export type RunAgent = {
  key: string;
  label: string;
  kind: "map" | "live";
  /** "yes" needs a model, "partly" falls back to rules/APIs, "no" never uses one. */
  ai: "yes" | "partly" | "no";
  does: string;
  /** Left-menu page this agent fills: profile, competitors, adoption, problems, benchmarks, people, companies, distribution, signals, content. */
  page: string;
  status: AgentStatus;
  counts: Record<string, number>;
  note: string | null;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  elapsed_s: number | null;
  items: RunItem[];
};

export type LiveRun = {
  id: string;
  url: string | null;
  status: RunStatus;
  map_run_id: string | null;
  model_label: string | null;
  no_model: boolean;
  error: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
};

export type ModelInfo = { configured: boolean; provider: string | null; model: string | null; label: string | null };

export type RunLatest = {
  run: LiveRun | null;
  model: ModelInfo;
  website_url: string | null;
  agents: RunAgent[];
  server_now: string;
};

/** While a run is going (or just finished): each page's state, and how many items it holds once done. */
export type PageState = { status: AgentStatus; n: number | null };

export type MenuCounts = { signals_new: number; in_review: Record<string, number>; run_active: boolean; pages?: Record<string, PageState> };

/** Left-menu page key → path. */
export const PAGE_HREF: Record<string, string> = {
  profile: "/profile",
  competitors: "/competitors",
  adoption: "/adoption",
  problems: "/problems",
  benchmarks: "/benchmarks",
  people: "/people",
  companies: "/accounts",
  distribution: "/distribution",
  signals: "/signals",
  content: "/content",
};

export const PAGE_LABEL: Record<string, string> = {
  profile: "Profile",
  competitors: "Competitor map",
  adoption: "Adoption",
  problems: "Problems",
  benchmarks: "Benchmarks",
  people: "People",
  companies: "Companies",
  distribution: "Distribution",
  signals: "Signals",
  content: "Content hub",
};

export function runActive(run: LiveRun | null | undefined): boolean {
  return !!run && (run.status === "queued" || run.status === "running");
}
