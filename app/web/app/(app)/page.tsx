import type { Metadata } from "next";
import { AlertTriangle } from "lucide-react";
import { TodayList } from "@/components/today/TodayList";
import { KpiStrip } from "@/components/today/KpiStrip";
import { RunStrip } from "@/components/run/RunStrip";
import { api, apiSafe, getMe } from "@/lib/api";
import { fmtTime, greeting } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { Today } from "@/lib/types";
import type { RunLatest } from "@/lib/types-run";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const [t, me, live] = await Promise.all([api<Today>("/v1/today"), getMe(), apiSafe<RunLatest>("/v1/run/latest")]);
  const first = (me?.user.name || me?.user.email.split("@")[0] || "").split(/\s+/)[0];
  const hour = new Date().getHours();
  const run = t.last_run;
  const today = new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div>
      <header className="mb-6">
        <div className="eyebrow mb-1.5">{today}</div>
        <h1 className="text-[22px] font-[700] tracking-[-0.01em] text-fg">
          {greeting(hour)}
          {first ? `, ${first.charAt(0).toUpperCase()}${first.slice(1)}` : ""}
        </h1>
        <p className="mt-1 text-[13.5px] text-fg-2">Here is what deserves a reply, a review or a send today at {t.workspace.name}.</p>
      </header>

      <RunStrip latest={live.data} now={new Date().getTime()} />
      <KpiStrip stats={t.stats} />

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-fg-3" aria-label="Last signal scan">
        {run ? (
          <span>
            {run.finished_at ? (
              <>
                Scanned at {fmtTime(run.started_at)}
                {run.candidates != null && <> · {run.candidates} looked at</>}
                {run.kept != null && <> · <span className="num text-fg-2">{run.kept}</span> kept</>}
              </>
            ) : (
              <>Scan in progress since {fmtTime(run.started_at)}</>
            )}
          </span>
        ) : (
          <span>No scan has run yet. Use Run now on Signals to start one.</span>
        )}
        {run?.failed_sources?.map((f) => (
          <span key={f.platform} className="inline-flex items-center gap-1 text-warn" title={f.error ?? undefined}>
            <AlertTriangle className="size-3.5" aria-hidden /> {platformLabel(f.platform)} check failed
          </span>
        ))}
      </div>

      <TodayList data={t} />
    </div>
  );
}
