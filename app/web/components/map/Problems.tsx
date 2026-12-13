"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { Chip, type Tone } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import { fmtDate } from "@/lib/format";
import type { MapData, Pain, TopicLinks } from "@/lib/types-map";
import { ExtLink, Info, Section } from "./Section";
import { C, compact } from "./util";

const FIT: Record<Pain["fit"], { label: string; tone: Tone; color: string }> = {
  solved: { label: "Solved today", tone: "ok", color: "var(--ok)" },
  partly: { label: "Partly", tone: "lift", color: "var(--brand-lift)" },
  not_fit: { label: "Not a fit", tone: "neutral", color: "var(--text-3)" },
};

const total = (p: Pain, source: string) => p.counts.filter((c) => c.source === source).reduce((s, c) => s + c.count, 0);
const has = (p: Pain, source: string) => p.counts.some((c) => c.source === source);

/** Proof chips for a problem or use case, from the content hub's topic (single source of truth for links). */
export function ProofChips({ topic, compactChips }: { topic: TopicLinks; compactChips?: boolean }) {
  if (!topic) return null;
  const chips: [string, string | null][] = [
    ["Blog", topic.blog_url],
    ["Doc", topic.doc_url],
    ["Code", topic.code_url],
    ["Preview", topic.preview_url],
    ["Why it matters", topic.brief_url],
  ];
  const shown = chips.filter(([, u]) => !!u);
  if (!shown.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map(([l, u]) => (
        <a
          key={l}
          href={u!}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(
            "inline-flex items-center rounded-full border border-line-strong px-2 font-[600] text-fg-2 hover:border-fg-3 hover:text-fg",
            compactChips ? "h-5 text-[10.5px]" : "h-6 text-[11.5px]",
          )}
        >
          {l} ↗<span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}

export function ProblemsSection({ map }: { map: MapData }) {
  const [open, setOpen] = useState<string | null>(null);
  const pains = map.pains;
  const product = map.profile?.product_name || map.profile?.company_name || "the product";
  const maxGh = Math.max(1, ...pains.map((p) => total(p, "github")));
  const maxSo = Math.max(1, ...pains.map((p) => total(p, "stack_overflow")));
  const years = [...new Set(pains.flatMap((p) => p.counts.map((c) => c.year)))].sort();
  return (
    <Section id="problems" eyebrow={`What engineers share in public, and how ${product} helps`} title={map.headlines.pains?.headline || `What engineers struggle with, and how ${product} answers each`}>
      {!pains.length ? (
        <p className="text-[13px] text-fg-3">Problems appear after the next Live run.</p>
      ) : (
        <div>
          <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] text-fg-2">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-5 rounded-full" style={{ background: "linear-gradient(90deg, var(--ok), var(--brand-lift), var(--text-3))" }} aria-hidden />
              GH issues{years.length ? ` ${years[0]}–${years[years.length - 1]}` : ""}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-5 rounded-full" style={{ background: C.so }} aria-hidden />
              Stack Overflow questions
            </span>
            <Info>
              Blog, Doc and Code link the proof for each problem; Preview is the draft page; Why it matters is the brief with how often it comes up and what was measured.
            </Info>
          </div>
          <ul className="space-y-2">
            {pains.map((p) => {
              const isOpen = open === p.id;
              const gh = total(p, "github");
              const so = total(p, "stack_overflow");
              return (
                <li key={p.id} className="rounded-[12px] border border-line">
                  <div className="grid gap-x-4 gap-y-2 px-3.5 py-3 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_auto_minmax(0,1.6fr)_auto] md:items-center">
                    <div className="text-[13.5px] font-[600]">{p.name}</div>
                    <div className="space-y-1 text-[11px]">
                      <Bar label="GH" value={has(p, "github") ? gh : null} max={maxGh} color={FIT[p.fit].color} />
                      <Bar label="SO" value={has(p, "stack_overflow") ? so : null} max={maxSo} color={C.so} />
                    </div>
                    <div>
                      <Chip tone={FIT[p.fit].tone} className="uppercase tracking-wide">
                        {FIT[p.fit].label}
                      </Chip>
                    </div>
                    <div className="text-[12.5px] text-fg-2">
                      {p.our_answer && <span className="font-[650] text-fg">{p.our_answer} </span>}
                      {p.fit === "not_fit" && p.fit_reason && <span>{p.fit_reason}</span>}
                      <div className="mt-1.5">
                        <ProofChips topic={p.topic} compactChips />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : p.id)}
                      aria-expanded={isOpen}
                      aria-label={isOpen ? `Hide details for ${p.name}` : `Show details for ${p.name}`}
                      className="justify-self-end rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg"
                    >
                      <ChevronDown className={cn("size-4 transition-transform", isOpen && "rotate-180")} />
                    </button>
                  </div>
                  {isOpen && (
                    <div className="space-y-3 border-t border-line bg-surface-2/40 px-3.5 py-3 text-[12.5px]">
                      {p.fit !== "not_fit" && p.fit_reason && <p className="text-fg-2">{p.fit_reason}</p>}
                      {p.proof && (
                        <p>
                          <span className="font-[650] text-fg-2">Proof inside: </span>
                          {p.proof}
                        </p>
                      )}
                      {p.counts.length > 0 && <Trend pain={p} years={years} />}
                      {p.exemplars.length > 0 && (
                        <div>
                          <div className="mb-1 font-[650] text-fg-2">Example issues</div>
                          <ul className="space-y-1">
                            {p.exemplars.map((e, i) => (
                              <li key={i} className="flex flex-wrap gap-x-2">
                                <ExtLink href={e.url} icon className="text-fg">
                                  {e.title || e.url.replace(/^https?:\/\//, "")}
                                </ExtLink>
                                <span className="text-fg-3">{[e.source, e.date ? fmtDate(e.date, { month: "short", year: "numeric" }) : null].filter(Boolean).join(" · ")}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {p.volume_note && <p className="text-fg-3">{p.volume_note}</p>}
                      <ProofChips topic={p.topic} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Section>
  );
}

function Bar({ label, value, max, color }: { label: string; value: number | null; max: number; color: string }) {
  return (
    <div className="grid grid-cols-[20px_1fr_40px] items-center gap-1.5">
      <span className="font-[600] text-fg-3">{label}</span>
      <span className="h-1.5 rounded-full bg-surface-2" aria-hidden>
        {value != null && <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (value / max) * 100)}%`, background: color }} />}
      </span>
      <span className="num text-right text-fg-2">{value == null ? "n/a" : compact(value)}</span>
    </div>
  );
}

function Trend({ pain, years }: { pain: Pain; years: number[] }) {
  const gh = years.map((y) => pain.counts.find((c) => c.source === "github" && c.year === y)?.count ?? 0);
  const max = Math.max(1, ...gh);
  return (
    <div>
      <div className="mb-1 font-[650] text-fg-2">GitHub issues by year</div>
      <div className="flex items-end gap-2">
        {years.map((y, i) => (
          <div key={y} className="flex w-10 flex-col items-center gap-0.5">
            <span className="num text-[10.5px] text-fg-2">{compact(gh[i])}</span>
            <span className="w-full rounded-t-sm" style={{ height: `${Math.max(2, (gh[i] / max) * 40)}px`, background: FIT[pain.fit].color }} aria-hidden />
            <span className="num text-[10.5px] text-fg-3">{y}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
