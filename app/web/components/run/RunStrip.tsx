import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { timeAgo } from "@/lib/format";
import { runActive, type RunLatest } from "@/lib/types-run";
import { StatusIcon } from "./Timeline";
import { progress } from "./runFormat";

const RECENT_MS = 24 * 3600 * 1000;

/** Compact Live run status for Today: shown while a run is going or for a day after it finished. */
export function RunStrip({ latest, now }: { latest: RunLatest | null; now: number }) {
  const run = latest?.run;
  if (!latest || !run) return null;
  const active = runActive(run);
  const ended = run.finished_at ? new Date(run.finished_at).getTime() : 0;
  if (!active && (!ended || now - ended > RECENT_MS)) return null;
  const p = progress(latest.agents);
  return (
    <Link
      href="/run"
      className="card mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 text-[13px] transition-colors hover:border-line-strong"
      aria-label="Open Live run"
    >
      <StatusIcon status={active ? "running" : p.failed ? "failed" : "done"} />
      <span className="font-[650] text-fg">{active ? "Live run in progress" : "Live run finished"}</span>
      <span className="text-fg-2">
        {active ? (
          <>
            {p.running ? `${p.running.label} · ` : ""}
            <span className="num">{p.finished}</span> of {p.total} agents done
          </>
        ) : (
          <>
            {timeAgo(run.finished_at, now)} · <span className="num">{p.done}</span> done
            {p.failed > 0 && <> · {p.failed} failed</>}
            {p.skipped > 0 && <> · {p.skipped} skipped</>}
          </>
        )}
      </span>
      <span className="ml-auto inline-flex items-center gap-1 text-[12.5px] font-[600] text-fg-2">
        Open <ArrowRight className="size-3.5" aria-hidden />
      </span>
    </Link>
  );
}
