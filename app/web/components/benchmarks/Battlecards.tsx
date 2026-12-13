"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";
import type { Competitor } from "@/lib/types-map";
import { ExtLink, Rich } from "./parts";
import { label } from "./util";

const GROUPS: Competitor["group"][] = ["incumbent", "direct", "cloud", "adjacent"];

export function Battlecards({ competitors, open }: { competitors: Competitor[]; open?: boolean }) {
  return (
    <details className="card group" open={open}>
      <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-3.5 text-[15px] font-[650] [&::-webkit-details-marker]:hidden">
        Competitor battlecards <span className="num ml-1.5 font-[450] text-fg-3">{competitors.length}</span>
        <ChevronDown className="ml-auto size-4 text-fg-3 transition-transform group-open:rotate-180" aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-line px-5 py-4">
        {GROUPS.map((g) => {
          const items = competitors.filter((c) => c.group === g);
          if (!items.length) return null;
          return (
            <div key={g}>
              <div className="eyebrow mb-1.5">{label(g)}</div>
              <ul className="grid gap-2 md:grid-cols-2">
                {items.map((c) => (
                  <li key={c.id} id={`bc-${c.id}`} className="scroll-mt-6">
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
