"use client";

import { useMemo, useState } from "react";
import { Plus, Minus } from "lucide-react";
import { Chip } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import type { MapData, UseCase } from "@/lib/types-map";
import { ExtLink, Info, Section } from "./Section";
import { RESULT, compact, decades, firstSentence, logDomain, logScale, scrollToId } from "./util";

const stripUnit = (s: string | null | undefined, fallback: string) => (s ? s.replace(/\s*\(.*?\)\s*$/, "") : fallback);
const unitOf = (s: string | null | undefined) => s?.match(/\(([^)]+)\)\s*$/)?.[1] ?? "";

const LANES: { key: UseCase["tier"]; label: string }[] = [
  { key: "pitch_now", label: "Pitch now" },
  { key: "design_partner", label: "With a design partner" },
  { key: "after_roadmap", label: "After the roadmap" },
  { key: "alongside", label: "Works alongside" },
];

function Dot({ u, size = 10 }: { u: UseCase; size?: number }) {
  return <span className={cn("inline-block shrink-0", u.needs_feature ? "rounded-[2px]" : "rounded-full")} style={{ width: size, height: size, background: RESULT[u.result].color }} aria-hidden />;
}

export function UseCaseMapSection({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "The product";
  const ucs = map.use_cases;
  const xl = map.profile?.axis_x_label;
  const yl = map.profile?.axis_y_label;
  const placed = ucs.filter((u) => (u.axis_x ?? 0) > 0 && (u.axis_y ?? 0) > 0);
  const features = [...new Set(ucs.map((u) => u.needs_feature).filter(Boolean))] as string[];
  return (
    <Section
      id="usecase-map"
     
      eyebrow={`Where ${product} wins, by industry and use case`}
      title={map.headlines.use_cases?.headline || `Every use case has a ${stripUnit(xl, "budget")} and a ${stripUnit(yl, "horizon")}. ${product} wins where both fit.`}
    >
      {!ucs.length ? (
        <p className="text-[13px] text-fg-3">Use cases appear after the next Live run.</p>
      ) : (
        <div className="space-y-5">
          {placed.length > 0 && <UcChart ucs={placed} xl={xl} yl={yl} product={product} />}
          <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-fg-2">
            {(Object.keys(RESULT) as UseCase["result"][]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2 py-0.5 font-[600] uppercase tracking-wide">
                <span className="size-2 rounded-full" style={{ background: RESULT[k].color }} aria-hidden />
                {k === "win" ? `${product} wins` : RESULT[k].label}
              </span>
            ))}
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-fg-3" aria-hidden /> greenfield-friendly
            </span>
            {features.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-[1px] bg-fg-3" aria-hidden /> usually needs {features.length === 1 ? features[0] : "a roadmap feature"}
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {LANES.map((l) => {
              const items = ucs.filter((u) => u.tier === l.key);
              if (!items.length) return null;
              return (
                <div key={l.key}>
                  <div className="eyebrow mb-1.5">
                    {l.label} <span className="num normal-case text-fg-3">{items.length}</span>
                  </div>
                  <ul className="space-y-1">
                    {items.map((u) => (
                      <li key={u.id}>
                        <a href={`#uc-${u.key}`} className="inline-flex items-center gap-1.5 text-[12.5px] text-fg hover:underline">
                          <Dot u={u} size={8} />
                          {u.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
          {ucs.some((u) => u.budget_source) && (
            <p className="text-[12px] text-fg-3">
              Budgets come from published sources where they exist
              {(() => {
                const pub = ucs.filter((u) => u.budget_source?.startsWith("http"));
                return pub.length ? (
                  <>
                    {" ("}
                    {pub.slice(0, 6).map((u, i) => (
                      <span key={u.id}>
                        {i > 0 && ", "}
                        <ExtLink href={u.budget_source}>{u.name}</ExtLink>
                      </span>
                    ))}
                    {")"}
                  </>
                ) : null;
              })()}
              ; the others are practitioner norms.
            </p>
          )}
        </div>
      )}
    </Section>
  );
}

function UcChart({ ucs, xl, yl, product }: { ucs: UseCase[]; xl: string | null | undefined; yl: string | null | undefined; product: string }) {
  const [hover, setHover] = useState<string | null>(null);
  const W = 760, H = 420, L = 56, R = 24, T = 20, B = 44;
  const xd = logDomain(ucs.map((u) => u.axis_x!));
  const yd = logDomain(ucs.map((u) => u.axis_y!));
  const x = logScale(xd[0], xd[1], L, W - R);
  const y = logScale(yd[0], yd[1], H - B, T);
  const wins = ucs.filter((u) => u.result === "win");
  const zone = wins.length
    ? { x0: Math.min(...wins.map((u) => x(u.axis_x!))) - 16, x1: Math.max(...wins.map((u) => x(u.axis_x!))) + 16, y0: Math.min(...wins.map((u) => y(u.axis_y!))) - 16, y1: Math.max(...wins.map((u) => y(u.axis_y!))) + 16 }
    : null;
  const h = ucs.find((u) => u.id === hover);
  const xu = unitOf(xl), yu = unitOf(yl);
  return (
    <div className="relative rounded-[14px] border border-line bg-surface-2/50 p-2 sm:p-3">
      <div className="overflow-x-auto scroll-thin">
        <div className="relative min-w-[620px]">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Use cases by ${xl ?? "x"} and ${yl ?? "y"}`}>
            {decades(xd).map((v) => (
              <g key={`x${v}`}>
                <line x1={x(v)} x2={x(v)} y1={T} y2={H - B} className="stroke-line" />
                <text x={x(v)} y={H - B + 16} textAnchor="middle" className="fill-fg-3 text-[10.5px]">
                  {compact(v)} {xu}
                </text>
              </g>
            ))}
            {decades(yd).map((v) => (
              <g key={`y${v}`}>
                <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="stroke-line" />
                <text x={L - 6} y={y(v) + 3} textAnchor="end" className="fill-fg-3 text-[10.5px]">
                  {compact(v)} {yu}
                </text>
              </g>
            ))}
            {zone && (
              <g>
                <rect x={zone.x0} y={zone.y0} width={zone.x1 - zone.x0} height={zone.y1 - zone.y0} rx={10} style={{ fill: "color-mix(in srgb, var(--ok) 9%, transparent)", stroke: "var(--ok)" }} strokeWidth={1.2} />
                <text x={zone.x0 + 8} y={zone.y1 - 7} className="fill-ok text-[10.5px] font-[700] uppercase tracking-wider">
                  {product} wins
                </text>
              </g>
            )}
            {ucs.map((u) => {
              const cx = x(u.axis_x!), cy = y(u.axis_y!);
              const color = RESULT[u.result].color;
              const right = cx > W * 0.72;
              return (
                <g
                  key={u.id}
                  tabIndex={0}
                  role="link"
                  aria-label={`${u.name}: ${u.axis_x_text ?? ""}, ${u.axis_y_text ?? ""}, ${RESULT[u.result].label}`}
                  onMouseEnter={() => setHover(u.id)}
                  onMouseLeave={() => setHover(null)}
                  onFocus={() => setHover(u.id)}
                  onBlur={() => setHover(null)}
                  onClick={() => scrollToId(`uc-${u.key}`)}
                  onKeyDown={(e) => e.key === "Enter" && scrollToId(`uc-${u.key}`)}
                  className="cursor-pointer outline-none"
                >
                  {u.needs_feature ? (
                    <rect x={cx - 6} y={cy - 6} width={12} height={12} rx={2} style={{ fill: "none", stroke: color }} strokeWidth={2} />
                  ) : (
                    <circle cx={cx} cy={cy} r={hover === u.id ? 8 : 6.5} style={{ fill: color }} />
                  )}
                  <text x={right ? cx - 11 : cx + 11} y={cy + 4} textAnchor={right ? "end" : "start"} className={cn("text-[11.5px]", u.result === "lose" ? "fill-fg-3" : "fill-fg")}>
                    {u.name}
                  </text>
                </g>
              );
            })}
            <text x={(L + W - R) / 2} y={H - 6} textAnchor="middle" className="fill-fg-3 text-[10px] uppercase tracking-wider">
              ← must be faster · {stripUnit(xl, "x")} · can be slower →
            </text>
            <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} textAnchor="middle" className="fill-fg-3 text-[10px] uppercase tracking-wider">
              {stripUnit(yl, "y")} · kept longer →
            </text>
          </svg>
          {h && (
            <div
              className="pointer-events-none absolute z-20 w-60 rounded-[10px] border border-line bg-surface p-2.5 text-[12px] shadow-lg"
              style={{ left: `${Math.min(70, (x(h.axis_x!) / W) * 100)}%`, top: `${Math.min(70, (y(h.axis_y!) / H) * 100 + 4)}%` }}
            >
              <div className="font-[650] text-fg">{h.name}</div>
              <div className="mt-0.5 text-fg-2">
                {[h.axis_x_text, h.axis_y_text].filter(Boolean).join(" · ")}
              </div>
              <div className="mt-0.5 text-fg-3">
                {RESULT[h.result].label} · {LANES.find((l) => l.key === h.tier)?.label}
                {h.needs_feature ? ` · needs ${h.needs_feature}` : ""}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────── 05 · How the product solves these use cases

export function SolutionsSection({ map, onSeeAccounts }: { map: MapData; onSeeAccounts: (key: string) => void }) {
  const product = map.profile?.product_name || map.profile?.company_name || "The product";
  const ucs = map.use_cases;
  const xh = stripUnit(map.profile?.axis_x_label, "Budget");
  const yh = stripUnit(map.profile?.axis_y_label, "Horizon");
  const roadmap = useMemo(() => {
    const lanes = new Map<string, UseCase[]>();
    for (const u of ucs.filter((u) => u.tier === "after_roadmap")) {
      const k = u.needs_feature || "the roadmap";
      lanes.set(k, [...(lanes.get(k) ?? []), u]);
    }
    return lanes;
  }, [ucs]);
  const alongside = ucs.filter((u) => u.tier === "alongside");
  if (!ucs.length) return null;
  return (
    <Section id="solutions" eyebrow="Use-case solutions" title={`How ${product} solves these use cases`}>
      <div className="space-y-5">
        {(["pitch_now", "design_partner"] as const).map((tier) => {
          const items = ucs.filter((u) => u.tier === tier);
          if (!items.length) return null;
          return <Lane key={tier} title={tier === "pitch_now" ? "Pitch now" : "With a design partner"} items={items} xh={xh} yh={yh} proof onSeeAccounts={onSeeAccounts} />;
        })}
        {(roadmap.size > 0 || alongside.length > 0) && (
          <>
            <h3 className="pt-2 text-[15px] font-[650]">What {product} takes on next, as the roadmap ships</h3>
            {[...roadmap.entries()].map(([feature, items]) => (
              <Lane key={feature} title={`With ${feature}`} items={items} xh={xh} yh={yh} />
            ))}
            {alongside.length > 0 && <Lane title="Works alongside" items={alongside} xh={xh} yh={yh} />}
          </>
        )}
      </div>
    </Section>
  );
}

function Lane({ title, items, xh, yh, proof, onSeeAccounts }: { title: string; items: UseCase[]; xh: string; yh: string; proof?: boolean; onSeeAccounts?: (key: string) => void }) {
  return (
    <div className="rounded-[12px] border border-line">
      <div className="border-b border-line px-3.5 py-2 text-[13px] font-[650]">{title}</div>
      <div className="hidden grid-cols-[minmax(0,1.1fr)_100px_100px_minmax(0,2fr)_28px] gap-3 px-3.5 pt-2 md:grid">
        <span className="eyebrow">Use case</span>
        <span className="eyebrow">{xh}</span>
        <span className="eyebrow">{yh}</span>
        <span className="eyebrow">What it is</span>
      </div>
      <ul className="divide-y divide-line">
        {items.map((u) => (
          <UcRow key={u.id} u={u} proof={proof} onSeeAccounts={onSeeAccounts} />
        ))}
      </ul>
    </div>
  );
}

function UcRow({ u, proof, onSeeAccounts }: { u: UseCase; proof?: boolean; onSeeAccounts?: (key: string) => void }) {
  const [open, setOpen] = useState(false);
  const [first, rest] = firstSentence(u.job);
  const writeup = u.topic?.blog_url || u.topic?.doc_url || u.topic?.preview_url || null;
  const code = u.topic?.code_url || null;
  return (
    <li id={`uc-${u.key}`} className="scroll-mt-6 px-3.5 py-2.5">
      <div className="grid gap-x-3 gap-y-1 md:grid-cols-[minmax(0,1.1fr)_100px_100px_minmax(0,2fr)_28px] md:items-start">
        <span className="flex items-center gap-2 text-[13px] font-[600]">
          <Dot u={u} />
          {u.name}
        </span>
        <span className="num text-[12.5px] text-fg-2">{u.axis_x_text ?? "–"}</span>
        <span className="num text-[12.5px] text-fg-2">{u.axis_y_text ?? "–"}</span>
        <span className="text-[12.5px] text-fg-2">
          {first}
          {proof && (writeup || code) && (
            <Chip tone="ok" className="ml-1.5 uppercase tracking-wide">
              {writeup && code ? "Write-up + code" : writeup ? "Write-up" : "Code"}
            </Chip>
          )}
        </span>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? `Hide ${u.name}` : `Show ${u.name}`} className="justify-self-end rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg">
          {open ? <Minus className="size-4" /> : <Plus className="size-4" />}
        </button>
      </div>
      {open && (
        <div className="mt-2.5 space-y-2.5 text-[12.5px] md:ml-[calc(10%+8px)]">
          {rest && <p className="text-fg-2">{rest}</p>}
          {u.includes.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow mr-1">Includes</span>
              {u.includes.map((i) => (
                <Chip key={i} tone="outline">
                  {i}
                </Chip>
              ))}
            </div>
          )}
          {u.industries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="eyebrow mr-1">Industries</span>
              {u.industries.map((i) => (
                <Chip key={i}>{i}</Chip>
              ))}
            </div>
          )}
          {u.budget_source && (
            <p className="text-[11.5px] text-fg-3">
              Budget: {u.budget_source.startsWith("http") ? <ExtLink href={u.budget_source}>published source</ExtLink> : u.budget_source}
              {u.budget_source.startsWith("http") && <Info url={u.budget_source} />}
            </p>
          )}
          {proof && (writeup || code) && (
            <div className="max-w-md rounded-[10px] border border-line bg-surface-2/40 p-2.5">
              <div className="eyebrow mb-1.5">Proof</div>
              {writeup && (
                <div className="flex items-center gap-2">
                  <Chip tone="ok">Write-up</Chip>
                  <ExtLink href={writeup} icon>
                    {u.topic?.title || u.name}
                  </ExtLink>
                </div>
              )}
              {code && (
                <div className="mt-1 flex items-center gap-2">
                  <Chip tone="lift">Code</Chip>
                  <ExtLink href={code} icon>
                    Runnable demo on GitHub
                  </ExtLink>
                </div>
              )}
            </div>
          )}
          {proof && onSeeAccounts && u.accounts > 0 && (
            <button type="button" onClick={() => onSeeAccounts(u.key)} className="text-[12.5px] font-[600] text-fg hover:underline">
              See {u.accounts} target {u.accounts === 1 ? "account" : "accounts"} ↓
            </button>
          )}
        </div>
      )}
    </li>
  );
}
