import { ExternalLink } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { fmtDate, fmtNum } from "@/lib/format";
import { platformColor, platformLabel } from "@/lib/platforms";
import type { Analytics } from "@/lib/types";

function Sparkline({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) return <div className="h-8" />;
  const w = 120;
  const h = 32;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 3 - ((v - min) / span) * (h - 6)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-[120px]" aria-hidden preserveAspectRatio="none">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

export function AnalyticsView({ data }: { data: Analytics }) {
  const platforms = [...new Set(data.daily.map((d) => d.platform))];
  const rows = platforms
    .map((p) => {
      const series = data.daily.filter((d) => d.platform === p).sort((a, b) => a.date.localeCompare(b.date));
      const last = series[series.length - 1];
      return { platform: p, series, last };
    })
    .sort((a, b) => (b.last?.impressions ?? 0) - (a.last?.impressions ?? 0));
  const total = rows.reduce((s, r) => s + (r.last?.impressions ?? 0), 0);
  const totalDelta = rows.reduce((s, r) => s + (r.last?.d_impressions ?? 0), 0);

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          eyebrow="Last 30 days"
          title="Impressions by platform"
          hint="Total views on your live posts, with the change since the day before."
          action={
            <div className="text-right">
              <div className="num text-[20px] font-[700] text-fg">{fmtNum(total)}</div>
              <Delta value={totalDelta} />
            </div>
          }
        />
        {rows.length === 0 ? (
          <EmptyState title="No numbers yet">Once posts are live and stats are collected each morning, views show up here.</EmptyState>
        ) : (
          <ul className="divide-y divide-line border-t border-line">
            {rows.map((r) => (
              <li key={r.platform} className="flex items-center gap-4 px-5 py-3">
                <PlatformDot platform={r.platform} withLabel className="w-32 text-[13px] text-fg" />
                <span className="hidden text-[12px] text-fg-3 sm:inline">{r.last?.live_posts ?? 0} live posts</span>
                <div className="ml-auto hidden sm:block">
                  <Sparkline values={r.series.map((d) => d.impressions)} color={platformColor(r.platform)} />
                </div>
                <div className="w-24 text-right">
                  <div className="num text-[14px] font-[650]">{fmtNum(r.last?.impressions)}</div>
                  <Delta value={r.last?.d_impressions ?? 0} />
                </div>
                <div className="hidden w-24 text-right md:block">
                  <div className="num text-[13px] text-fg-2">{fmtNum(r.last?.reactions)}</div>
                  <div className="text-[11px] text-fg-3">reactions</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Top posts" hint="Most viewed in the last 30 days." />
          {data.top_posts.length === 0 ? (
            <EmptyState className="py-6" title="No posts with views yet" />
          ) : (
            <ol className="px-2 pb-2">
              {data.top_posts.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 rounded-[10px] px-3 py-2 hover:bg-surface-2">
                  <span className="num w-4 text-[12px] text-fg-3">{i + 1}</span>
                  <PlatformDot platform={p.platform} />
                  <div className="min-w-0 flex-1">
                    {p.live_url ? (
                      <a href={p.live_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-[13px] text-fg hover:underline">
                        <span className="truncate">{p.title}</span> <ExternalLink className="size-3 shrink-0 text-fg-3" aria-hidden />
                      </a>
                    ) : (
                      <span className="block truncate text-[13px] text-fg">{p.title}</span>
                    )}
                    <span className="text-[11.5px] text-fg-3">{platformLabel(p.platform)}</span>
                  </div>
                  <div className="text-right">
                    <div className="num text-[13px] font-[600]">{fmtNum(p.impressions)}</div>
                    <div className="num text-[11px] text-fg-3">{fmtNum(p.reactions)} reactions</div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Card>
        <Card>
          <CardHeader title="Recent digests" hint="What Warmgraph sent to Slack or would send." />
          {data.digests.length === 0 ? (
            <EmptyState className="py-6" title="No digests yet">Connect Slack in Settings to get a morning summary and a live-today wrap-up.</EmptyState>
          ) : (
            <ul className="space-y-3 px-5 pb-5">
              {data.digests.map((d, i) => (
                <li key={`${d.kind}-${d.date}-${i}`} className="rounded-[10px] bg-surface-2 p-3">
                  <div className="mb-1 flex items-center justify-between">
                    <span className="eyebrow">{d.kind.replace("_", " ")}</span>
                    <span className="text-[11.5px] text-fg-3">
                      {fmtDate(d.date)} · {d.status}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-[12.5px] text-fg-2">{d.text}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function Delta({ value }: { value: number }) {
  if (!value) return <div className="num text-[11.5px] text-fg-3">no change</div>;
  return (
    <div className={`num text-[11.5px] font-[600] ${value > 0 ? "text-ok" : "text-crit"}`}>
      {value > 0 ? "▲" : "▼"} {fmtNum(Math.abs(value))}
    </div>
  );
}
