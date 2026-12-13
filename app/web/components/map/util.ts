import type { FactLabel, UseCase } from "@/lib/types-map";

export const label = (s: string | null | undefined) => (s ? s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()) : "");

export const FACT: Record<FactLabel, string> = { V: "Verified", VENDOR: "Vendor", INDEP: "Independent", COMPETITOR_RUN: "Competitor-run", UNVERIFIED: "Unverified" };

/** One colour system for the map; CSS variables so light and dark themes both work. */
export const C = {
  own: "var(--ok)",
  win: "var(--ok)",
  contested: "var(--d-hire)",
  other: "var(--text-3)",
  so: "var(--d-social)",
  strength: "var(--ok)",
  tradeoff: "var(--warn)",
  gap: "var(--crit)",
  heat: "var(--d-hire)",
  grid: "var(--border)",
} as const;

export const RESULT: Record<UseCase["result"], { label: string; color: string }> = {
  win: { label: "Wins", color: C.win },
  contested: { label: "Contested", color: C.contested },
  lose: { label: "Another system wins", color: C.other },
};

/** Log scale: value → [r0, r1] over [d0, d1] (both > 0). */
export function logScale(d0: number, d1: number, r0: number, r1: number) {
  const a = Math.log10(d0);
  const b = Math.log10(d1);
  return (v: number) => r0 + ((Math.log10(Math.max(v, d0)) - a) / (b - a || 1)) * (r1 - r0);
}

/** Powers of ten that cover [min, max]. */
export function logDomain(values: number[]): [number, number] {
  const v = values.filter((x) => x > 0);
  if (!v.length) return [1, 10];
  const lo = 10 ** Math.floor(Math.log10(Math.min(...v)));
  let hi = 10 ** Math.ceil(Math.log10(Math.max(...v)));
  if (hi <= lo) hi = lo * 10;
  return [lo, hi];
}

export function decades([lo, hi]: [number, number]): number[] {
  const out: number[] = [];
  for (let v = lo; v <= hi * 1.0001; v *= 10) out.push(v);
  return out;
}

export function compact(n: number): string {
  if (n >= 1e9) return `${+(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `${+(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `${+(n / 1e3).toFixed(1)}k`;
  if (n > 0 && n < 1) return String(+n.toPrecision(2));
  return String(+n.toFixed(1));
}

export function firstSentence(s: string | null | undefined): [string, string] {
  if (!s) return ["", ""];
  const m = s.match(/^(.+?[.!?])(\s|$)/);
  if (!m) return [s, ""];
  return [m[1], s.slice(m[0].length).trim()];
}

export function scrollToId(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
}
