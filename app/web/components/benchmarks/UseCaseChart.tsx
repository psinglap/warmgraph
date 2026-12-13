"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { UseCase } from "@/lib/types-map";
import { RESULT, compact, decades, logDomain, logScale } from "./util";

export const stripUnit = (s: string | null | undefined, fallback: string) => (s ? s.replace(/\s*\(.*?\)\s*$/, "") : fallback);
const unitOf = (s: string | null | undefined) => s?.match(/\(([^)]+)\)\s*$/)?.[1] ?? "";

export const LANES: { key: UseCase["tier"]; label: string }[] = [
  { key: "pitch_now", label: "Pitch now" },
  { key: "design_partner", label: "With a design partner" },
  { key: "after_roadmap", label: "After the roadmap" },
  { key: "alongside", label: "Works alongside" },
];

export function Dot({ u, size = 10 }: { u: UseCase; size?: number }) {
  return <span className={cn("inline-block shrink-0", u.needs_feature ? "rounded-[2px]" : "rounded-full")} style={{ width: size, height: size, background: RESULT[u.result].color }} aria-hidden />;
}

/** Use cases on the two decisive requirements (log axes). Hover for detail; click opens the use case. */
export function UcChart({ ucs, xl, yl, product }: { ucs: UseCase[]; xl: string | null | undefined; yl: string | null | undefined; product: string }) {
  const router = useRouter();
  const [hover, setHover] = useState<string | null>(null);
  const open = (u: UseCase) => router.push(`/problems/${u.id}`);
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
                  onClick={() => open(u)}
                  onKeyDown={(e) => e.key === "Enter" && open(u)}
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

