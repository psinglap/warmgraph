"use client";

import { useMemo } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { fmtDate } from "@/lib/format";
import type { Attribute, Benchmark, Competitor, MapData } from "@/lib/types-map";
import { ExtLink, Info, Rich, Section } from "./Section";
import { C, FACT, compact, decades, label, logDomain, logScale } from "./util";

const RATING: Record<Attribute["rating"], { label: string; cls: string }> = {
  strength: { label: "strength", cls: "border-[color-mix(in_srgb,var(--ok)_45%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)]" },
  tradeoff: { label: "trade-off", cls: "border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--warn)_12%,transparent)]" },
  gap: { label: "gap", cls: "border-[color-mix(in_srgb,var(--crit)_45%,transparent)] bg-[color-mix(in_srgb,var(--crit)_10%,transparent)]" },
};

type Row = { key: string; vendor: string; own: boolean; result: Benchmark | null; attrs: Map<string, Attribute> };

export function BenchmarksSection({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "The product";
  const tiles = map.tiles.filter((t) => t.traceable).slice(0, 4);
  const metric = useMemo(() => {
    const count = (id: string) => map.benchmarks.filter((b) => b.metric_id === id && b.value_low != null).length;
    return [...map.decision_metrics].sort((a, b) => Number(b.is_winning_dimension) - Number(a.is_winning_dimension) || count(b.id) - count(a.id))[0];
  }, [map.benchmarks, map.decision_metrics]);
  const hasAny = tiles.length || map.benchmarks.length || map.heat.length || map.competitors.length;
  return (
    <Section id="benchmarks" no="03" eyebrow="Benchmarks and competitors" title={map.headlines.benchmarks?.headline || `Where ${product} wins on published numbers`}>
      {!hasAny ? (
        <p className="text-[13px] text-fg-3">Benchmarks and competitors appear after the next map run.</p>
      ) : (
        <div className="space-y-7">
          {tiles.length > 0 && (
            <div className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
              {tiles.map((t) => (
                <div key={t.id} className="min-w-0">
                  <div className="num flex items-center text-[30px] font-[650] leading-none tracking-[-0.02em] text-ok sm:text-[36px]">
                    {t.value}
                    <Info url={t.url} label={t.source_label ? FACT[t.source_label] : null} date={t.published_on ? fmtDate(t.published_on, { month: "short", year: "numeric" }) : null} />
                  </div>
                  <p className="mt-1.5 text-[13px] text-fg">{t.metric}</p>
                  {t.comparison && <p className="mt-0.5 text-[12px] text-fg-3">{t.comparison}</p>}
                </div>
              ))}
            </div>
          )}
          {metric && <Board map={map} metricId={metric.id} product={product} />}
          {map.heat.length > 0 && <Heatmap map={map} />}
          {map.competitors.length > 0 && <Battlecards competitors={map.competitors} />}
        </div>
      )}
    </Section>
  );
}

function Board({ map, metricId, product }: { map: MapData; metricId: string; product: string }) {
  const metric = map.decision_metrics.find((m) => m.id === metricId)!;
  const attrCols = [...new Set(map.attributes.map((a) => a.attribute))].slice(0, 4);
  const rows = useMemo(() => {
    const by = new Map<string, Row>();
    const nameOf = (cid: string | null) => (cid ? map.competitors.find((c) => c.id === cid)?.name ?? "" : product);
    for (const b of map.benchmarks.filter((x) => x.metric_id === metricId)) {
      const key = b.own ? "own" : b.competitor_id ?? b.vendor;
      const cur = by.get(key);
      if (!cur || (cur.result?.value_low == null && b.value_low != null)) by.set(key, { key, vendor: b.own ? product : b.vendor, own: b.own, result: b, attrs: cur?.attrs ?? new Map() });
    }
    for (const a of map.attributes) {
      const key = a.competitor_id ?? "own";
      const cur = by.get(key) ?? { key, vendor: nameOf(a.competitor_id), own: !a.competitor_id, result: null, attrs: new Map() };
      cur.attrs.set(a.attribute, a);
      by.set(key, cur);
    }
    const lo = (r: Row) => r.result?.value_low ?? Infinity;
    return [...by.values()].filter((r) => r.vendor).sort((a, b) => Number(b.own) - Number(a.own) || (metric.better === "higher" ? lo(b) - lo(a) : lo(a) - lo(b)));
  }, [map, metricId, product, metric.better]);
  const values = rows.flatMap((r) => [r.result?.value_low, r.result?.value_high]).filter((v): v is number => v != null && v > 0);
  const dom = logDomain(values);
  const W = 100;
  const x = logScale(dom[0], dom[1], 2, W - 2);
  const sources = [...new Set(rows.map((r) => r.result?.url).filter(Boolean))] as string[];
  const unit = metric.unit ? ` (${metric.unit})` : "";
  return (
    <div className="rounded-[12px] border border-line p-3.5">
      <div className="overflow-x-auto scroll-thin">
        <div className="min-w-[640px]">
          <div className="grid items-end gap-x-2 pb-2" style={{ gridTemplateColumns: `150px minmax(200px,1fr) repeat(${attrCols.length}, 92px)` }}>
            <span />
            <span className="eyebrow">{`Published ${metric.name}${unit}`}</span>
            {attrCols.map((a) => (
              <span key={a} className="eyebrow truncate text-center" title={a}>
                {a}
              </span>
            ))}
          </div>
          <ul className="space-y-1">
            {rows.map((r) => {
              const b = r.result;
              const has = b?.value_low != null;
              return (
                <li
                  key={r.key}
                  className={cn("grid items-center gap-x-2 rounded-[8px] px-1 py-1.5", r.own && "bg-[color-mix(in_srgb,var(--ok)_10%,transparent)]")}
                  style={{ gridTemplateColumns: `150px minmax(200px,1fr) repeat(${attrCols.length}, 92px)` }}
                >
                  <span className={cn("truncate text-right text-[12.5px]", r.own ? "font-[700] text-fg" : "font-[550] text-fg-2")}>{r.vendor}</span>
                  <span className="relative h-6">
                    {decades(dom).map((v) => (
                      <span key={v} className="absolute top-0 h-full w-px bg-line" style={{ left: `${x(v)}%` }} aria-hidden />
                    ))}
                    {has ? (
                      <>
                        <span
                          className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full"
                          style={{ left: `${x(b!.value_low!)}%`, width: `${Math.max(0, x(b!.value_high ?? b!.value_low!) - x(b!.value_low!))}%`, background: r.own ? C.own : "var(--text-3)", opacity: 0.6 }}
                          aria-hidden
                        />
                        <span
                          className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{ left: `${x(b!.value_low!)}%`, background: r.own ? C.own : "var(--text-2)" }}
                          aria-hidden
                        />
                        <span
                          className={cn("num absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-2 text-[11px]", r.own ? "font-[650] text-ok" : "text-fg-2")}
                          style={{ left: `${x(b!.value_high ?? b!.value_low!)}%` }}
                        >
                          {compact(b!.value_low!)}
                          {b!.value_high && b!.value_high !== b!.value_low ? `–${compact(b!.value_high)}` : ""} {b!.unit ?? metric.unit ?? ""}
                          <Info url={b!.url} label={FACT[b!.label]} date={b!.published_on ? fmtDate(b!.published_on, { month: "short", year: "numeric" }) : null} align="right">
                            {[b!.conditions, b!.hardware].filter(Boolean).join(" · ") || "Conditions not published"}
                          </Info>
                        </span>
                      </>
                    ) : (
                      <span className="absolute inset-y-0 left-[30%] flex items-center text-[11px] text-fg-3">no comparable result published</span>
                    )}
                  </span>
                  {attrCols.map((a) => {
                    const at = r.attrs.get(a);
                    return (
                      <span key={a} className="flex justify-center">
                        {at ? (
                          <span title={`${a}: ${at.value} (${RATING[at.rating].label})`} className={cn("max-w-full truncate rounded-full border px-2 py-[1px] text-[11px] text-fg", RATING[at.rating].cls)}>
                            {at.value}
                          </span>
                        ) : (
                          <span className="text-[11px] text-fg-3">–</span>
                        )}
                      </span>
                    );
                  })}
                </li>
              );
            })}
          </ul>
          <div className="grid gap-x-2 pt-1" style={{ gridTemplateColumns: `150px minmax(200px,1fr) repeat(${attrCols.length}, 92px)` }}>
            <span />
            <span className="relative h-4">
              {decades(dom).map((v) => (
                <span key={v} className="num absolute -translate-x-1/2 text-[10px] text-fg-3" style={{ left: `${x(v)}%` }}>
                  {compact(v)}
                </span>
              ))}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-fg-3">
            <span className="uppercase tracking-wider">Log scale · {metric.better === "lower" ? "left is better" : "right is better"}</span>
            {attrCols.length > 0 && (
              <span className="flex gap-3">
                {(["strength", "tradeoff", "gap"] as const).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <span className={cn("size-2.5 rounded-full border", RATING[k].cls)} aria-hidden />
                    {RATING[k].label}
                  </span>
                ))}
              </span>
            )}
          </div>
        </div>
      </div>
      {sources.length > 0 && (
        <p className="mt-3 text-[12px] text-fg-3">
          Sources are vendor benchmarks and docs:{" "}
          {sources.map((u, i) => (
            <span key={u}>
              {i > 0 && ", "}
              <ExtLink href={u}>{new URL(u).hostname.replace(/^www\./, "")}</ExtLink>
            </span>
          ))}
          . Each vendor tests on its own hardware and settings.
        </p>
      )}
    </div>
  );
}

const DOT: Record<string, number> = { H: 14, M: 9, L: 5 };

function Heatmap({ map }: { map: MapData }) {
  const industries = [...new Set(map.heat.map((h) => h.industry))];
  const comps = [...new Set(map.heat.map((h) => h.competitor))];
  return (
    <div>
      <h3 className="mb-2 text-[14px] font-[650]">Where competitors are concentrated</h3>
      <div className="overflow-x-auto rounded-[12px] border border-line scroll-thin">
        <table className="w-full min-w-[560px] text-[12px]">
          <thead>
            <tr className="border-b border-line">
              <th className="eyebrow px-3 py-2 text-left">Vendor</th>
              {industries.map((i) => (
                <th key={i} className="eyebrow px-1.5 py-2 text-center">
                  {i}
                </th>
              ))}
              <th className="eyebrow px-3 py-2 text-left">Geography</th>
            </tr>
          </thead>
          <tbody>
            {comps.map((c) => {
              const cells = map.heat.filter((h) => h.competitor === c);
              return (
                <tr key={c} className="border-b border-line last:border-0">
                  <td className="px-3 py-2 font-[600]">{c}</td>
                  {industries.map((i) => {
                    const h = cells.find((x) => x.industry === i);
                    return (
                      <td key={i} className="px-1.5 py-2 text-center">
                        {h ? (
                          <span
                            className="inline-block rounded-full align-middle"
                            style={{ width: DOT[h.level], height: DOT[h.level], background: C.heat, opacity: h.level === "L" ? 0.55 : 1 }}
                            title={`${c} · ${i}: ${h.level}${h.logo_count != null ? ` · ${h.logo_count} published logos` : ""}`}
                          />
                        ) : (
                          <span className="text-fg-3" aria-label="none published">
                            ·
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td className="px-3 py-2 text-fg-2">{cells.find((x) => x.region)?.region ?? ""}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const GROUPS: Competitor["group"][] = ["incumbent", "direct", "cloud", "adjacent"];

function Battlecards({ competitors }: { competitors: Competitor[] }) {
  return (
    <details className="group rounded-[12px] border border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3.5 py-2.5 text-[13.5px] font-[650] [&::-webkit-details-marker]:hidden">
        Battlecards <span className="num ml-1.5 font-[450] text-fg-3">{competitors.length}</span>
        <ChevronDown className="ml-auto size-4 text-fg-3 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-line px-3.5 py-3">
        {GROUPS.map((g) => {
          const items = competitors.filter((c) => c.group === g);
          if (!items.length) return null;
          return (
            <div key={g}>
              <div className="eyebrow mb-1.5">{label(g)}</div>
              <ul className="grid gap-2 md:grid-cols-2">
                {items.map((c) => (
                  <li key={c.id}>
                    <details className="group/c rounded-[10px] border border-line">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden">
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-[600]">{c.name}</span>
                          {c.summary && <span className="block truncate text-[12px] text-fg-2">{c.summary}</span>}
                        </span>
                        <ChevronDown className="size-4 shrink-0 text-fg-3 transition-transform group-open/c:rotate-180" aria-hidden />
                      </summary>
                      <dl className="grid gap-3 border-t border-line px-3 py-3 text-[12.5px] sm:grid-cols-2">
                        <Card t="Where it wins for us" v={c.where_we_win} cls="text-ok" />
                        <Card t="Where it loses for us" v={c.where_we_lose} cls="text-crit" />
                        <Card t="Their strengths" v={c.strengths} />
                        <Card t="Their weaknesses" v={c.weaknesses} />
                        <Card t="Landmines (don't say)" v={c.landmines} cls="text-warn" />
                        <Card t="Pricing" v={c.pricing_model} />
                        {c.domain && (
                          <div className="sm:col-span-2">
                            <ExtLink href={`https://${c.domain}`} icon>
                              {c.domain}
                            </ExtLink>
                          </div>
                        )}
                      </dl>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </details>
  );
}

function Card({ t, v, cls }: { t: string; v: unknown; cls?: string }) {
  if (v == null || v === "") return null;
  return (
    <div>
      <dt className={cn("mb-0.5 text-[11.5px] font-[650] text-fg-2", cls)}>{t}</dt>
      <dd>
        <Rich value={v} />
      </dd>
    </div>
  );
}
