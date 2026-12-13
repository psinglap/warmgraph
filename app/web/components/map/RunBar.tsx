"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Loader2, RefreshCw, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import type { MapRun } from "@/lib/types-map";

/** Research parts in run order; `no` matches research.map_phase_runs.phase_no (the GTM skill numbers). */
export const PHASES: { key: string; label: string; no: number }[] = [
  { key: "product", label: "Profile", no: 0 },
  { key: "competitors", label: "Competitors", no: 5 },
  { key: "adoption", label: "Adoption", no: 1 },
  { key: "pains", label: "Problems", no: 2 },
  { key: "benchmarks", label: "Benchmarks", no: 3 },
  { key: "use_cases", label: "Use cases", no: 4 },
  { key: "people", label: "People", no: 6 },
  { key: "accounts", label: "Companies", no: 7 },
  { key: "distribution", label: "Channels", no: 12 },
];

export function isRunning(run: MapRun) {
  return !!run && (run.status === "queued" || run.status === "running");
}

export function RunBar({ run }: { run: MapRun }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const running = isRunning(run);

  // While a run is in progress, refresh every few seconds so phases tick over.
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => router.refresh(), 5000);
    return () => clearInterval(t);
  }, [running, router]);

  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg("map/runs", { body: {} });
      toast("Map run started. This page updates as each part finishes.");
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  const phaseStatus = (key: string) => run?.phases.find((p) => p.phase === key)?.status ?? (running ? "queued" : null);
  const done = run?.phases.filter((p) => p.status === "done").length ?? 0;

  let line: string;
  if (!run) line = "Built from your onboarding answers and imports. Run a refresh to research the rest.";
  else if (running) line = `Researching… ${done} of ${PHASES.length} parts done`;
  else if (run.status === "failed") line = `Last run stopped ${timeAgo(run.finished_at ?? run.started_at)}. Parts that finished are kept.`;
  else line = `Last refreshed ${timeAgo(run.finished_at ?? run.started_at)}`;

  return (
    <div className="card mb-6 px-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="eyebrow mb-1">Research status</div>
          <p className="text-[13.5px] text-fg-2">{line}</p>
        </div>
        <Button variant="primary" onClick={start} loading={busy} disabled={running} icon={!busy && (running ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />)}>
          {running ? "Building…" : run ? "Refresh map" : "Build map"}
        </Button>
      </div>
      {(run || running) && (
        <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9" aria-label="Map research parts">
          {PHASES.map((p) => {
            const s = phaseStatus(p.key);
            return (
              <li key={p.key} className="min-w-0">
                <div
                  className={cn(
                    "h-1.5 rounded-full",
                    s === "done" ? "bg-ok" : s === "running" ? "bg-lift animate-pulse" : s === "failed" ? "bg-crit" : "bg-surface-3",
                  )}
                />
                <div className="mt-1.5 flex items-center gap-1 text-[11.5px] text-fg-2">
                  {s === "done" && <Check className="size-3 text-ok" aria-hidden />}
                  {s === "failed" && <X className="size-3 text-crit" aria-hidden />}
                  <span className="truncate">{p.label}</span>
                  <span className="sr-only">: {s ?? "not run"}</span>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <ApiNotice error={error} className="mt-3" />
    </div>
  );
}
