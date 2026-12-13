"use client";

import { useMemo, useState, type ReactNode } from "react";
import { fmtDate } from "@/lib/format";
import type { AdoptionRow, Channel, MapData } from "@/lib/types-map";
import { ExtLink, Info, Section } from "./Section";
import { C, FACT, compact, decades, label, logDomain, logScale } from "./util";

type Repo = { subject: string; name: string; stars: number; growth: number | null; own: boolean; url: string | null; pulled: string };

function repos(rows: AdoptionRow[]): Repo[] {
  const by = new Map<string, Repo>();
  for (const r of rows) {
    if (r.metric !== "github_stars" && r.metric !== "stars_growth_12m_pct") continue;
    const cur = by.get(r.subject) ?? { subject: r.subject, name: r.competitor || r.note || r.subject, stars: 0, growth: null, own: r.own, url: r.url, pulled: r.pulled_at };
    if (r.metric === "github_stars") cur.stars = r.value;
    else cur.growth = r.value;
    by.set(r.subject, cur);
  }
  return [...by.values()].filter((r) => r.stars > 0);
}

const STALE_MS = 548 * 86400000; // 18 months

export function AdoptionSection({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "The product";
  const repoRows = useMemo(() => repos(map.adoption), [map.adoption]);
  const downloads = map.adoption.filter((r) => r.metric === "downloads_30d").sort((a, b) => b.value - a.value);
  const series = map.adoption.filter((r) => r.metric === "stars_series" && r.own && r.period_end).sort((a, b) => (a.period_end! < b.period_end! ? -1 : 1));
  const channels = map.channels.filter((c) => c.audience_size && c.audience_size > 0).sort((a, b) => b.audience_size! - a.audience_size!).slice(0, 14);
  const headline = map.headlines.adoption?.headline;
  const empty = !map.anchors.length && !repoRows.length && !downloads.length && !channels.length;

  return (
    <Section id="adoption" eyebrow="Usage and adoption" title={headline || `How ${map.profile?.category || "the category"} is used today, and where ${product} stands`}>
      {empty ? (
        <p className="text-[13px] text-fg-3">Adoption numbers appear after the next Live run.</p>
      ) : (
        <div className="space-y-6">
          {map.anchors.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
              {map.anchors.map((a) => (
                <div key={a.id} className="min-w-0">
                  <div className="num flex items-center text-[28px] font-[650] leading-none tracking-[-0.02em] text-ok sm:text-[32px]">
                    {a.value}
                    <Info url={a.url} label={a.source_label ? FACT[a.source_label] : null} date={a.published_on ? fmtDate(a.published_on, { month: "short", year: "numeric" }) : null}>
                      {a.note}
                    </Info>
                  </div>
                  <p className="mt-1.5 text-[12.5px] leading-snug text-fg-2">{a.label}</p>
                </div>
              ))}
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {repoRows.length > 0 && <Momentum rows={repoRows} />}
            {downloads.length > 0 && <Downloads rows={downloads} />}
          </div>
          {series.length > 1 && <OwnGrowth series={series} product={product} rows={map.adoption} />}
          {channels.length > 0 && <Channels channels={channels} />}
        </div>
      )}
    </Section>
  );
}

function Panel({ title, info, children }: { title: string; info?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-[12px] border border-line p-3.5">
      <div className="mb-2 flex items-center text-[12.5px] font-[650] text-fg">
        {title}
        {info}
      </div>
      {children}
    </div>
  );
}

function Momentum({ rows }: { rows: Repo[] }) {
  const [hover, setHover] = useState<string | null>(null);
  const W = 520, H = 260, L = 40, R = 16, T = 14, B = 30;
  const xd = logDomain(rows.map((r) => r.stars));
  const x = logScale(xd[0], xd[1], L, W - R);
  const gs = rows.map((r) => r.growth ?? 0);
  const g0 = Math.min(0, ...gs), g1 = Math.max(10, ...gs) * 1.1;
  const y = (v: number) => T + (1 - (v - g0) / (g1 - g0 || 1)) * (H - T - B);
  const yt = [g0, (g0 + g1) / 2, g1].map((v) => Math.round(v));
  const noGrowth = rows.every((r) => r.growth == null);
  return (
    <Panel
      title="Size vs momentum on GitHub"
      info={
        <Info>
          Stars from the GitHub API; growth is the share of stars added in the last 12 months.{noGrowth ? " Growth needs a GitHub token in Settings → Connections." : ""}
        </Info>
      }
    >
      <div className="overflow-x-auto scroll-thin">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[420px]" role="img" aria-label="GitHub stars against 12-month star growth">
          {decades(xd).map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={T} y2={H - B} className="stroke-line" />
              <text x={x(v)} y={H - B + 16} textAnchor="middle" className="fill-fg-3 text-[10px]">
                {compact(v)}
              </text>
            </g>
          ))}
          {yt.map((v) => (
            <g key={v}>
              <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-line" strokeDasharray={v === 0 ? undefined : "2 3"} />
              <text x={L - 6} y={y(v) + 3} textAnchor="end" className="fill-fg-3 text-[10px]">
                {v}%
              </text>
            </g>
          ))}
          {rows.map((r) => {
            const cx = x(r.stars), cy = y(r.growth ?? 0);
            const show = r.own || hover === r.subject;
            return (
              <g key={r.subject} onMouseEnter={() => setHover(r.subject)} onMouseLeave={() => setHover(null)} className="cursor-default">
                <circle cx={cx} cy={cy} r={r.own ? 7 : 5} style={{ fill: r.own ? C.own : "var(--text-3)", opacity: r.growth == null ? 0.45 : 1 }} />
                <title>{`${r.name} · ${compact(r.stars)} stars${r.growth != null ? ` · +${r.growth}% in 12 months` : ""}`}</title>
                {show && (
                  <text x={cx + 9} y={cy - 8} className={r.own ? "fill-ok text-[11px] font-[650]" : "fill-fg-2 text-[10.5px]"}>
                    {r.name}
                    {r.growth != null ? ` · +${r.growth}%` : ""}
                  </text>
                )}
              </g>
            );
          })}
          <text x={(L + W - R) / 2} y={H - 2} textAnchor="middle" className="fill-fg-3 text-[9.5px] uppercase tracking-wider">
            Stars · log scale
          </text>
        </svg>
      </div>
    </Panel>
  );
}

function Downloads({ rows }: { rows: AdoptionRow[] }) {
  const d = logDomain(rows.map((r) => r.value));
  const s = logScale(d[0] / 10 || 1, d[1], 0, 100);
  return (
    <Panel title="Monthly client downloads" info={<Info>Last-30-day downloads from PyPI (pypistats), npm and crates.io. Registry downloads count installs by builds and teams, so they show real use better than stars. Log scale.</Info>}>
      <ul className="space-y-1.5">
        {rows.map((r) => {
          const last = r.note?.match(/last release (\d{4}-\d{2}-\d{2})/)?.[1];
          const stale = last ? new Date(r.pulled_at).getTime() - new Date(last).getTime() > STALE_MS : false;
          const color = r.own ? C.own : stale ? "var(--crit)" : "var(--text-3)";
          return (
            <li key={r.subject} className="grid grid-cols-[minmax(0,42%)_1fr_auto] items-center gap-2 text-[12px]">
              <ExtLink href={r.url} className={r.own ? "truncate font-[650] text-ok" : "truncate"}>
                {r.subject}
              </ExtLink>
              <span className="h-2 rounded-full bg-surface-2" aria-hidden>
                <span className="block h-full rounded-full" style={{ width: `${Math.max(3, s(r.value))}%`, background: color }} />
              </span>
              <span className="num w-14 text-right text-fg-2" title={stale ? `Last release ${last}` : r.note ?? undefined}>
                {compact(r.value)}
                {stale && <span className="sr-only"> (unmaintained, last release {last})</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function OwnGrowth({ series, product, rows }: { series: AdoptionRow[]; product: string; rows: AdoptionRow[] }) {
  const W = 600, H = 150, L = 44, R = 20, T = 14, B = 26;
  const t = series.map((r) => new Date(r.period_end!).getTime());
  const t0 = Math.min(...t), t1 = Math.max(...t);
  const v1 = Math.max(...series.map((r) => r.value));
  const x = (ms: number) => L + ((ms - t0) / (t1 - t0 || 1)) * (W - L - R);
  const y = (v: number) => T + (1 - v / (v1 || 1)) * (H - T - B);
  const pts = series.map((r, i) => [x(t[i]), y(r.value)] as const);
  const subject = series[0].subject;
  const forks = rows.find((r) => r.subject === subject && r.metric === "github_forks")?.value;
  const ownDl = rows.filter((r) => r.own && r.metric === "downloads_30d");
  return (
    <Panel title={`${product}'s growth`} info={<Info url={`https://github.com/${subject}`}>Stars over time, sampled from the GitHub stargazer list ({subject}).</Info>}>
      <div className="overflow-x-auto scroll-thin">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[420px]" role="img" aria-label={`${product} GitHub stars over time`}>
          <line x1={L} x2={W - R} y1={H - B} y2={H - B} className="stroke-line" />
          <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" style={{ stroke: C.own }} strokeWidth={2} />
          {pts.map(([px, py], i) => (
            <g key={i}>
              <circle cx={px} cy={py} r={3.5} style={{ fill: C.own }} />
              <text x={px} y={H - B + 15} textAnchor={i === 0 ? "start" : i === pts.length - 1 ? "end" : "middle"} className="fill-fg-3 text-[10px]">
                {fmtDate(series[i].period_end, { month: "short", year: "2-digit" })}
              </text>
              <text x={px} y={py - 8} textAnchor={i === pts.length - 1 ? "end" : "middle"} className="fill-fg-2 text-[10px]">
                {compact(series[i].value)}
              </text>
            </g>
          ))}
        </svg>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-fg-2">
        {forks != null && (
          <span>
            Forks <span className="num font-[600] text-fg">{compact(forks)}</span>
          </span>
        )}
        {ownDl.map((d) => (
          <span key={d.subject}>
            {d.subject} <span className="num font-[600] text-fg">{compact(d.value)}</span>/month
            <Info>Registry downloads: how often builds and teams install the client in the last 30 days.</Info>
          </span>
        ))}
      </div>
    </Panel>
  );
}

const HOLDER: Record<string, { label: string; color: string }> = {
  neutral: { label: "Neutral", color: "var(--text-3)" },
  competitor: { label: "Competitor-owned", color: "var(--warn)" },
  us: { label: "Own", color: C.own },
};

function Channels({ channels }: { channels: Channel[] }) {
  const d = logDomain(channels.map((c) => c.audience_size!));
  const s = logScale(d[0] / 10 || 1, d[1], 0, 100);
  return (
    <Panel title="Where engineers gather: channels by audience size" info={<Info>Audience sizes as each channel publishes them (members, subscribers, attendees). Log scale.</Info>}>
      <div className="mb-2 flex flex-wrap gap-3 text-[11.5px] text-fg-2">
        {Object.values(HOLDER).map((h) => (
          <span key={h.label} className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: h.color }} aria-hidden />
            {h.label}
          </span>
        ))}
      </div>
      <ul className="space-y-1.5">
        {channels.map((c) => (
          <li key={c.id} className="grid grid-cols-[minmax(0,40%)_1fr_auto] items-center gap-2 text-[12px]">
            <span className="min-w-0 truncate">
              <ExtLink href={c.url} className="text-fg">
                {c.name}
              </ExtLink>
              <span className="text-fg-3"> · {label(c.family)}</span>
            </span>
            <span className="h-2 rounded-full bg-surface-2" aria-hidden>
              <span className="block h-full rounded-full" style={{ width: `${Math.max(3, s(c.audience_size!))}%`, background: HOLDER[c.held_by ?? "neutral"]?.color }} />
            </span>
            <span className="num w-12 text-right text-fg-2">{compact(c.audience_size!)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
