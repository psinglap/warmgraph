"use client";

import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { fmtDate } from "@/lib/format";
import type { Attribute, Benchmark, MapData } from "@/lib/types-map";
import { ExtLink, Info } from "./parts";
import { C, FACT, compact, decades, logDomain, logScale } from "./util";

const RATING: Record<Attribute["rating"], { label: string; cls: string }> = {
  strength: { label: "strength", cls: "border-[color-mix(in_srgb,var(--ok)_45%,transparent)] bg-[color-mix(in_srgb,var(--ok)_12%,transparent)]" },
  tradeoff: { label: "trade-off", cls: "border-[color-mix(in_srgb,var(--warn)_45%,transparent)] bg-[color-mix(in_srgb,var(--warn)_12%,transparent)]" },
  gap: { label: "gap", cls: "border-[color-mix(in_srgb,var(--crit)_45%,transparent)] bg-[color-mix(in_srgb,var(--crit)_10%,transparent)]" },
};

type Row = { key: string; vendor: string; own: boolean; result: Benchmark | null; attrs: Map<string, Attribute> };

/** One vendor board: published metric ranges (log scale) with attribute pills per vendor. */
export function Board({ map, metricId, product }: { map: MapData; metricId: string; product: string }) {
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

