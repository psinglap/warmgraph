import { History } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Chip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { fmtDateTime } from "@/lib/format";
import { platformColor, platformLabel } from "@/lib/platforms";
import type { SignalRun } from "@/lib/types";

const RUN_TONE: Record<string, Tone> = { done: "ok", running: "lift", queued: "neutral", failed: "crit", cancelled: "outline" };
const RUN_LABEL: Record<string, string> = { done: "Done", running: "Running", queued: "Queued", failed: "Failed", cancelled: "Cancelled" };

function duration(a: string, b: string | null) {
  if (!b) return null;
  const s = Math.max(0, Math.round((new Date(b).getTime() - new Date(a).getTime()) / 1000));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}

export function RunsList({ runs }: { runs: SignalRun[] }) {
  if (!runs.length) {
    return (
      <Card>
        <EmptyState icon={<History className="size-5" />} title="No scans yet">
          Press Run now to scan every platform for the first time.
        </EmptyState>
      </Card>
    );
  }
  return (
    <ul className="space-y-3" aria-label="Recent scans">
      {runs.map((r) => {
        const failed = r.sources.filter((s) => s.status === "failed");
        return (
          <li key={r.id}>
            <Card className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="text-[14px] font-[650]">{fmtDateTime(r.started_at)}</span>
                <Chip tone={RUN_TONE[r.status] ?? "neutral"}>{RUN_LABEL[r.status] ?? r.status}</Chip>
                <span className="text-[12.5px] text-fg-2">
                  {r.candidates != null && (
                    <>
                      <span className="num font-[600] text-fg">{r.candidates}</span> looked at ·{" "}
                    </>
                  )}
                  {r.kept != null && (
                    <>
                      <span className="num font-[600] text-fg">{r.kept}</span> kept
                    </>
                  )}
                  {r.rejected != null && <> · {r.rejected} set aside</>}
                </span>
                {duration(r.started_at, r.finished_at) && <span className="text-[12px] text-fg-3">took {duration(r.started_at, r.finished_at)}</span>}
                {r.tags_searched != null && (
                  <span className="ml-auto text-[12px] text-fg-3">
                    {r.tags_searched} tags · {r.phrases_searched ?? 0} phrases
                  </span>
                )}
              </div>
              {r.sources.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {r.sources.map((s) => (
                    <span
                      key={s.platform}
                      title={s.error ?? undefined}
                      className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-[2px] text-[11.5px] text-fg-2"
                    >
                      <span className="size-1.5 rounded-full" style={{ background: platformColor(s.platform) }} aria-hidden />
                      {platformLabel(s.platform)}
                      <span className={s.status === "ok" ? "text-ok" : s.status === "failed" ? "text-crit" : "text-fg-3"}>
                        {s.status === "ok" ? `${s.kept ?? 0}/${s.candidates ?? 0}` : s.status === "failed" ? "failed" : "skipped"}
                      </span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-[12.5px] text-fg-3">{r.status === "running" ? "Platforms report in as they finish." : "No per-platform results were recorded."}</p>
              )}
              {failed.length > 0 && (
                <ul className="mt-3 space-y-1 text-[12.5px] text-fg-2">
                  {failed.map((f) => (
                    <li key={f.platform}>
                      <span className="font-[600] text-warn">⚠ {platformLabel(f.platform)}:</span> {f.error || "The check failed. It will be retried on the next scan."}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
