"use client";

import Link from "next/link";
import { useState } from "react";
import { Map as MapIcon, Star } from "lucide-react";
import { Heatmap } from "@/components/benchmarks/Heatmap";
import { ExtLink, Info, Rich } from "@/components/benchmarks/parts";
import { Drawer } from "@/components/ui/Drawer";
import { fmtDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Section } from "@/components/map/Section";
import { C, FACT, compact, label } from "@/components/map/util";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import type { Attribute, Competitor, MapData } from "@/lib/types-map";

const GROUPS: { key: Competitor["group"]; label: string; hint: string }[] = [
  { key: "incumbent", label: "Incumbents", hint: "The default buyers already run" },
  { key: "direct", label: "Direct", hint: "Same job, same buyer" },
  { key: "cloud", label: "Cloud services", hint: "Managed offers from the big clouds" },
  { key: "adjacent", label: "Adjacent", hint: "Overlap on part of the job" },
];

const RATING_LABEL: Record<Attribute["rating"], string> = { strength: "Strength", tradeoff: "Trade-off", gap: "Gap" };

/** Like the market map's "Benchmarks and competitors": where the product wins on published numbers, every competitor by
 *  group, and where each one sells. A competitor's battlecard opens in a side panel. */
export function CompetitorMap({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "You";
  const comps = map.competitors;
  const [openId, setOpenId] = useState<string | null>(null);
  const tiles = map.tiles.filter((t) => t.traceable).slice(0, 4);
  const current = comps.find((c) => c.id === openId) ?? null;
  if (!comps.length) {
    return (
      <Card>
        <EmptyState icon={<MapIcon className="size-4" />} title="No competitors yet">
          Start a{" "}
          <Link href="/run" className="font-[600] text-fg underline decoration-line-strong underline-offset-2">
            Live run
          </Link>
          : the Competitors agent finds direct and adjacent competitors and maps where each is concentrated.
        </EmptyState>
      </Card>
    );
  }
  const stars = new Map<string, number>();
  for (const r of map.adoption) if (r.metric === "github_stars" && r.competitor) stars.set(r.competitor, Math.max(stars.get(r.competitor) ?? 0, r.value));
  const attrs = (id: string) => map.attributes.filter((a) => a.competitor_id === id).slice(0, 4);
  const groups = GROUPS.map((g) => ({ ...g, items: comps.filter((c) => c.group === g.key) })).filter((g) => g.items.length);

  return (
    <div className="space-y-5">
      {tiles.length > 0 && (
        <Section id="wins" eyebrow="Against competitors" title={map.headlines.benchmarks?.headline || `Where ${product} wins on published numbers`}>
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
          <p className="mt-4 text-[12px] text-fg-3">
            Vendor benchmarks and docs; each vendor tests on its own hardware and settings.{" "}
            <Link href="/benchmarks" className="font-[600] text-fg-2 hover:text-fg">
              Full vendor board →
            </Link>
          </p>
        </Section>
      )}

      <Section
        id="landscape"
        eyebrow="Competitive landscape"
        title={map.headlines.competitors?.headline || `${comps.length} competitors around ${product}, by how they compete`}
        sub={map.headlines.competitors?.subtitle}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {groups.map((g) => (
            <div key={g.key} className="min-w-0 rounded-[14px] border border-line bg-surface-2/50 p-2.5">
              <div className="px-1 pb-2">
                <div className="flex items-baseline justify-between">
                  <span className="text-[13px] font-[650] text-fg">{g.label}</span>
                  <span className="num text-[11.5px] text-fg-3">{g.items.length}</span>
                </div>
                <p className="text-[11.5px] text-fg-3">{g.hint}</p>
              </div>
              <ul className="space-y-2">
                {g.items.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(c.id)}
                      aria-label={`Open the ${c.name} battlecard`}
                      className="block w-full rounded-[11px] border border-line bg-surface px-3 py-2.5 text-left transition-colors hover:border-line-strong"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] bg-surface-3 text-[11px] font-[700] text-fg-2">{c.name.slice(0, 1).toUpperCase()}</span>
                        <span className="min-w-0 flex-1 truncate text-[13px] font-[650] text-fg">{c.name}</span>
                        {stars.get(c.name) ? (
                          <span className="num inline-flex items-center gap-0.5 text-[11.5px] text-fg-3" title="GitHub stars">
                            <Star className="size-3" aria-hidden />
                            {compact(stars.get(c.name)!)}
                          </span>
                        ) : null}
                      </div>
                      {c.summary && <p className="mt-1.5 line-clamp-2 text-[12px] leading-snug text-fg-2">{c.summary}</p>}
                      {attrs(c.id).length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {attrs(c.id).map((a, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-px text-[10.5px] text-fg-2"
                              title={`${RATING_LABEL[a.rating]}: ${a.attribute} ${a.value}`}
                            >
                              <span className="size-1.5 rounded-full" style={{ background: C[a.rating] }} aria-hidden />
                              {a.attribute}
                            </span>
                          ))}
                        </div>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {map.attributes.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-3 text-[11.5px] text-fg-2">
            {(Object.keys(RATING_LABEL) as Attribute["rating"][]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: C[k] }} aria-hidden />
                {RATING_LABEL[k]}
              </span>
            ))}
          </div>
        )}
      </Section>

      {map.heat.length > 0 && (
        <Section id="concentration" eyebrow="Where they sell" title="Where competitors are concentrated" sub="By industry, from published customer logos and case studies. Larger dot, more presence.">
          <Heatmap map={map} />
        </Section>
      )}

      <Drawer open={!!current} onClose={() => setOpenId(null)} eyebrow={current ? `Battlecard · ${label(current.group)}` : undefined} title={current?.name ?? ""}>
        {current && <Battlecard c={current} />}
      </Drawer>
    </div>
  );
}

function Battlecard({ c }: { c: Competitor }) {
  const rows: [string, unknown, string?][] = [
    ["Where we win", c.where_we_win, "text-ok"],
    ["Where we lose", c.where_we_lose, "text-crit"],
    ["Their strengths", c.strengths],
    ["Their weaknesses", c.weaknesses],
    ["Landmines (don't say)", c.landmines, "text-warn"],
    ["Pricing", c.pricing_model],
  ];
  return (
    <div className="space-y-4 text-[13px]">
      {c.summary && <p className="text-fg-2">{c.summary}</p>}
      <dl className="space-y-3.5">
        {rows.map(([t, v, cls]) =>
          v == null || v === "" ? null : (
            <div key={t}>
              <dt className={cn("mb-0.5 text-[11.5px] font-[650] text-fg-2", cls)}>{t}</dt>
              <dd>
                <Rich value={v} />
              </dd>
            </div>
          ),
        )}
      </dl>
      {c.domain && (
        <ExtLink href={`https://${c.domain}`} icon>
          {c.domain}
        </ExtLink>
      )}
    </div>
  );
}
