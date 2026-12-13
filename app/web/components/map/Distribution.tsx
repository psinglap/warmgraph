"use client";

import { useMemo, useState } from "react";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { fmtNum } from "@/lib/format";
import type { Channel } from "@/lib/types-map";
import { ExtLink, Section } from "./Section";
import { label } from "./util";

const PICKS: { key: "own" | "rent" | "earn"; label: string; hint: string }[] = [
  { key: "own", label: "Own", hint: "Channels you control" },
  { key: "rent", label: "Rent", hint: "Audiences you post into" },
  { key: "earn", label: "Earn", hint: "Places that choose to feature you" },
];

export function DistributionSection({ channels }: { channels: Channel[] }) {
  const [family, setFamily] = useState<string | null>(null);
  const families = useMemo(() => {
    const m = new Map<string, number>();
    channels.forEach((c) => m.set(c.family, (m.get(c.family) ?? 0) + 1));
    return [...m.entries()];
  }, [channels]);
  const shown = channels.filter((c) => !family || c.family === family);
  return (
    <Section id="distribution" eyebrow="Distribution" title="Where your buyers read, listen and ask">
      {!channels.length ? (
        <p className="text-[13px] text-fg-3">Channels appear after the next map run.</p>
      ) : (
        <div>
          <div className="mb-4 flex flex-wrap gap-1.5">
            <FilterChip active={!family} onClick={() => setFamily(null)} count={channels.length}>
              All
            </FilterChip>
            {families.map(([f, n]) => (
              <FilterChip key={f} active={family === f} onClick={() => setFamily(f)} count={n}>
                {label(f)}
              </FilterChip>
            ))}
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {PICKS.map((p) => {
              const items = shown.filter((c) => c.pick === p.key);
              return (
                <div key={p.key} className="rounded-[12px] bg-surface-2/60 p-2.5">
                  <div className="flex items-center justify-between px-1 pb-2">
                    <span className="eyebrow">
                      {p.label} <span className="normal-case text-fg-3">· {p.hint}</span>
                    </span>
                    <span className="num text-[11.5px] text-fg-3">{items.length}</span>
                  </div>
                  <ul className="space-y-2">
                    {items.map((c) => (
                      <li key={c.id} className="rounded-[10px] border border-line bg-surface px-3 py-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <ExtLink href={c.url} className="text-[13px] font-[600] text-fg">
                            {c.name}
                          </ExtLink>
                          {c.audience_size != null && <span className="num shrink-0 text-[11.5px] text-fg-3">{fmtNum(c.audience_size)}</span>}
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Chip tone="outline">{label(c.family)}</Chip>
                          {c.held_by === "competitor" && <Chip tone="warn">Competitor-held</Chip>}
                          {c.disclosure_required && <Chip>Disclose</Chip>}
                        </div>
                        {c.rules_text && <p className="mt-1.5 line-clamp-3 text-[12px] text-fg-2">{c.rules_text}</p>}
                        {(c.best_format || c.cadence) && <p className="mt-1 text-[11.5px] text-fg-3">{[c.best_format, c.cadence].filter(Boolean).join(" · ")}</p>}
                      </li>
                    ))}
                    {!items.length && <li className="px-1 pb-1 text-[12px] text-fg-3">Nothing here yet.</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Section>
  );
}
