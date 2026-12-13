"use client";

import { useState } from "react";
import { Card } from "@/components/ui/Card";
import { fmtDate } from "@/lib/format";
import type { CardKey, ChannelDay, ChannelSummary } from "@/lib/types-content";
import { compact } from "../util";

type MetricKey = "reach" | "views" | "reactions" | "comments" | "shares" | "clicks" | "stars" | "forks";
type DayKey = Exclude<keyof ChannelDay, "date">;

/** What each channel measures, in the order it matters there. `day` is the matching daily series column. */
const METRICS: Record<CardKey, { key: MetricKey; label: string; day: DayKey }[]> = {
  blog: [{ key: "views", label: "Views", day: "views" }, { key: "clicks", label: "Clicks", day: "clicks" }, { key: "comments", label: "Comments", day: "comments" }],
  docs: [{ key: "views", label: "Views", day: "views" }, { key: "clicks", label: "Clicks", day: "clicks" }],
  github: [{ key: "stars", label: "Stars", day: "stars" }, { key: "forks", label: "Forks", day: "forks" }, { key: "views", label: "Views", day: "views" }],
  youtube: [{ key: "views", label: "Views", day: "views" }, { key: "reactions", label: "Likes", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }],
  x: [{ key: "reach", label: "Impressions", day: "impressions" }, { key: "reactions", label: "Likes", day: "reactions" }, { key: "comments", label: "Replies", day: "comments" }, { key: "shares", label: "Reposts", day: "shares" }, { key: "clicks", label: "Clicks", day: "clicks" }],
  linkedin: [{ key: "reach", label: "Impressions", day: "impressions" }, { key: "reactions", label: "Reactions", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }, { key: "shares", label: "Reposts", day: "shares" }, { key: "clicks", label: "Clicks", day: "clicks" }],
  reddit: [{ key: "reactions", label: "Upvotes", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }, { key: "reach", label: "Views", day: "views" }],
  hacker_news: [{ key: "reactions", label: "Points", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }, { key: "clicks", label: "Clicks", day: "clicks" }],
  stack_overflow: [{ key: "views", label: "Views", day: "views" }, { key: "reactions", label: "Votes", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }],
  devto: [{ key: "reach", label: "Views", day: "views" }, { key: "reactions", label: "Reactions", day: "reactions" }, { key: "comments", label: "Comments", day: "comments" }],
};

export function ChannelStats({ card, series }: { card: ChannelSummary; series: ChannelDay[] }) {
  const metrics = METRICS[card.card] ?? METRICS.x;
  const [metric, setMetric] = useState(metrics[0]);
  const pipeline: [string, number, string?][] = [
    ["Posts", card.posts],
    ["Drafts", card.drafts],
    ["In review", card.in_review, card.in_review ? "text-warn" : undefined],
    ["Published", card.published],
  ];
  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
        {pipeline.map(([label, v, tone]) => (
          <Kpi key={label} label={label} value={String(v)} tone={tone} />
        ))}
        {metrics.slice(0, 4).map((m) => (
          <Kpi key={m.key} label={m.label} value={compact(card[m.key] ?? 0)} />
        ))}
      </div>
      <Card className="flex flex-col p-4">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="eyebrow">Last {series.length} days</div>
            <div className="text-[13px] font-[650] text-fg">
              {metric.label} per day <span className="font-[500] text-fg-3">· {series.reduce((n, d) => n + d.published, 0)} published</span>
            </div>
          </div>
          {metrics.length > 1 && (
            <div className="flex flex-wrap gap-1" role="group" aria-label="Metric">
              {metrics.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  aria-pressed={metric.key === m.key}
                  onClick={() => setMetric(m)}
                  className={
                    metric.key === m.key
                      ? "h-6 rounded-full bg-main px-2 text-[11.5px] font-[600] text-on-main"
                      : "h-6 rounded-full px-2 text-[11.5px] font-[550] text-fg-3 hover:bg-surface-2 hover:text-fg-2"
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <TrendBars series={series} day={metric.day} label={metric.label} />
      </Card>
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="card px-3 py-2.5">
      <div className="text-[11.5px] text-fg-3">{label}</div>
      <div className={`num mt-0.5 text-[20px] font-[650] leading-tight ${tone ?? "text-fg"}`}>{value}</div>
    </div>
  );
}

/** Small daily bar chart: one series, thin bars on a baseline, hover shows the day's value; days with a post published get a dot. */
export function TrendBars({ series, day, label }: { series: ChannelDay[]; day: DayKey; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 300, H = 72, gap = 2;
  const max = Math.max(1, ...series.map((d) => d[day]));
  const total = series.reduce((n, d) => n + d[day], 0);
  const bw = series.length ? W / series.length : W;
  const h = hover != null ? series[hover] : null;
  return (
    <div className="relative mt-auto">
      <div className="mb-1 h-4 text-[11.5px] text-fg-2" aria-live="polite">
        {h ? (
          <>
            {fmtDate(h.date)} · <span className="num font-[600] text-fg">{h[day].toLocaleString()}</span> {label.toLowerCase()}
            {h.published ? ` · ${h.published} published` : ""}
          </>
        ) : (
          <>
            <span className="num font-[600] text-fg">{compact(total)}</span> {label.toLowerCase()} in total
          </>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H + 8}`} className="h-[84px] w-full" preserveAspectRatio="none" role="img" aria-label={`${label} per day, last ${series.length} days: ${total} in total`} onMouseLeave={() => setHover(null)}>
        <line x1={0} x2={W} y1={H} y2={H} stroke="var(--border-strong)" strokeWidth={1} vectorEffect="non-scaling-stroke" />
        {series.map((d, i) => {
          const v = d[day];
          const bh = v ? Math.max(2, (v / max) * (H - 4)) : 0;
          const x = i * bw + gap / 2;
          return (
            <g key={d.date} onMouseEnter={() => setHover(i)}>
              <rect x={i * bw} y={0} width={bw} height={H + 8} fill="transparent" />
              {bh > 0 && <rect x={x} y={H - bh} width={Math.max(1, bw - gap)} height={bh} rx={Math.min(2, (bw - gap) / 2)} fill="var(--main)" opacity={hover == null || hover === i ? 1 : 0.45} />}
              {d.published > 0 && <circle cx={i * bw + bw / 2} cy={H + 5} r={2} fill="var(--text-3)" />}
            </g>
          );
        })}
      </svg>
      <div className="flex justify-between text-[10.5px] text-fg-3">
        <span>{series[0] ? fmtDate(series[0].date) : ""}</span>
        <span>Today</span>
      </div>
    </div>
  );
}
