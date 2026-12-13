"use client";

import Link from "next/link";
import { useMemo } from "react";
import { BarChart3 } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { fmtDate } from "@/lib/format";
import type { MapData } from "@/lib/types-map";
import { Board } from "./Board";
import { Info } from "./parts";
import { FACT } from "./util";

export function BenchmarksView({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "The product";
  const tiles = map.tiles.filter((t) => t.traceable).slice(0, 4);
  const metric = useMemo(() => {
    const count = (id: string) => map.benchmarks.filter((b) => b.metric_id === id && b.value_low != null).length;
    return [...map.decision_metrics].sort((a, b) => Number(b.is_winning_dimension) - Number(a.is_winning_dimension) || count(b.id) - count(a.id))[0];
  }, [map.benchmarks, map.decision_metrics]);
  if (!tiles.length && !map.benchmarks.length && !map.to_run?.length) {
    return (
      <Card>
        <EmptyState icon={<BarChart3 className="size-4" />} title="No benchmarks yet">
          Start a{" "}
          <Link href="/run" className="font-[600] text-fg underline decoration-line-strong underline-offset-2">
            Live run
          </Link>
          : the Benchmarks agent collects the category&apos;s common benchmarks, published numbers for you and your competitors, and the benchmarks worth running.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {tiles.length > 0 && (
        <Card className="px-5 py-5">
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 lg:grid-cols-4">
            {tiles.map((t) => (
              <div key={t.id} className="min-w-0">
                <div className="num flex items-center text-[30px] font-[650] leading-none tracking-[-0.02em] text-ok sm:text-[34px]">
                  {t.value}
                  <Info url={t.url} label={t.source_label ? FACT[t.source_label] : null} date={t.published_on ? fmtDate(t.published_on, { month: "short", year: "numeric" }) : null}>
                    {t.comparison}
                  </Info>
                </div>
                <p className="mt-1.5 text-[13px] text-fg">{t.metric}</p>
                {t.comparison && <p className="mt-0.5 text-[12px] text-fg-3">{t.comparison}</p>}
              </div>
            ))}
          </div>
        </Card>
      )}

      {metric && (
        <Card>
          <CardHeader
            eyebrow="Vendor board"
            title={map.headlines.benchmarks?.headline || `Where ${product} wins on published numbers`}
            hint="Each vendor's own published result for the metric buyers decide on, with how they compare on the attributes that matter."
          />
          <div className="px-5 pb-5">
            <Board map={map} metricId={metric.id} product={product} />
          </div>
        </Card>
      )}

      {(map.to_run?.length ?? 0) > 0 && (
        <Card>
          <CardHeader
            eyebrow="Benchmarks worth running"
            title={`${map.to_run!.length} runs that would prove where ${product} wins`}
            hint="Where no comparable published number exists, or a fair, reproducible run would settle it."
          />
          <ol className="divide-y divide-line border-t border-line">
            {map.to_run!.map((b, i) => (
              <li key={b.id} className="grid gap-1 px-5 py-3 sm:grid-cols-[28px_minmax(0,1fr)_minmax(0,1.2fr)] sm:gap-4">
                <span className="num text-[12px] font-[600] text-fg-3">{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-[650]">{b.name}</div>
                  <div className="text-[12px] text-fg-3">{[b.metric, b.versus.length ? `vs ${b.versus.join(", ")}` : null].filter(Boolean).join(" · ")}</div>
                </div>
                <div className="min-w-0 text-[12.5px] text-fg-2">
                  {b.why && <p>{b.why}</p>}
                  {b.how && <p className="text-fg-3">How: {b.how}</p>}
                </div>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {map.competitors.length > 0 && (
        <Link href="/competitors" className="card flex items-center justify-between px-5 py-3.5 text-[13px] font-[600] text-fg-2 hover:border-line-strong hover:text-fg">
          {map.competitors.length} competitors: landscape, where they sell and battlecards
          <span aria-hidden>→</span>
        </Link>
      )}
    </div>
  );
}
