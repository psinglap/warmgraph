import { fmtNum } from "@/lib/format";
import type { Today } from "@/lib/types";

export function KpiStrip({ stats }: { stats: Today["stats"] }) {
  const up = stats.d_impressions >= 0;
  return (
    <section aria-label="Today at a glance" className="card grid grid-cols-2 divide-line md:grid-cols-4 md:divide-x">
      <Kpi label="New signals today" value={fmtNum(stats.new_signals)} />
      <Kpi label="Engaged · 7 days" value={fmtNum(stats.engaged_7d)} />
      <Kpi
        label="Impressions today"
        value={fmtNum(stats.impressions)}
        extra={
          stats.d_impressions !== 0 && (
            <span className={`num text-[12px] font-[600] ${up ? "text-ok" : "text-crit"}`}>
              {up ? "▲" : "▼"} {fmtNum(Math.abs(stats.d_impressions))}
            </span>
          )
        }
      />
      <div className="px-5 py-4">
        <div className="eyebrow">Pipeline</div>
        <div className="mt-1.5 flex items-baseline gap-3 text-[13px] text-fg-2">
          <span>
            <span className="num text-[18px] font-[700] text-fg">{stats.scheduled}</span> scheduled
          </span>
          <span>
            <span className="num text-[18px] font-[700] text-fg">{stats.ready}</span> ready
          </span>
          <span>
            <span className="num text-[18px] font-[700] text-fg">{stats.in_review}</span> in review
          </span>
        </div>
      </div>
    </section>
  );
}

function Kpi({ label, value, extra }: { label: string; value: string; extra?: React.ReactNode }) {
  return (
    <div className="px-5 py-4">
      <div className="eyebrow">{label}</div>
      <div className="mt-1.5 flex items-baseline gap-2">
        <span className="num text-[22px] font-[700] tracking-[-0.01em] text-fg">{value}</span>
        {extra}
      </div>
    </div>
  );
}
