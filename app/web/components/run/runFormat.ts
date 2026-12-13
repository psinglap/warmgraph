import type { AgentStatus, RunAgent } from "@/lib/types-run";

export function fmtElapsed(s: number | null | undefined): string {
  if (s == null) return "";
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, "0")}s`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m`;
}

const COUNT_LABELS: Record<string, string> = {
  saved: "saved",
  searches: "searches",
  api_calls: "API calls",
  looked_at: "looked at",
  kept: "kept",
  drafted: "drafted",
  created: "new pages",
  problems: "problems",
  use_cases: "use cases",
  total: "pages in all",
  threads: "threads",
  new: "new",
  drafts: "drafts",
  failed: "failed",
};

export function countEntries(counts: Record<string, number>): { key: string; label: string; value: number }[] {
  return Object.entries(counts)
    .filter(([, v]) => typeof v === "number")
    .map(([key, value]) => ({ key, label: COUNT_LABELS[key] ?? key.replace(/_/g, " "), value }));
}

export const STATUS_LABEL: Record<AgentStatus, string> = {
  waiting: "Waiting",
  running: "Running",
  done: "Done",
  failed: "Failed",
  skipped: "Skipped",
};

export function progress(agents: RunAgent[]) {
  const finished = agents.filter((a) => a.status === "done" || a.status === "failed" || a.status === "skipped").length;
  return {
    finished,
    total: agents.length,
    done: agents.filter((a) => a.status === "done").length,
    failed: agents.filter((a) => a.status === "failed").length,
    skipped: agents.filter((a) => a.status === "skipped").length,
    running: agents.find((a) => a.status === "running") ?? null,
  };
}
