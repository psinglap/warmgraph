"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Item = { key: string; label: ReactNode; count?: number };

export function Tabs({ items, value, onChange, className, size = "md" }: { items: Item[]; value: string; onChange: (k: string) => void; className?: string; size?: "sm" | "md" }) {
  return (
    <div role="tablist" className={cn("flex items-center gap-1 overflow-x-auto scroll-thin border-b border-line", className)}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <button
            key={it.key}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(it.key)}
            className={cn(
              "relative -mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-2.5 font-[600] transition-colors",
              size === "sm" ? "h-8 text-[12.5px]" : "h-10 text-[13.5px]",
              active ? "border-main text-fg" : "border-transparent text-fg-3 hover:text-fg-2",
            )}
          >
            {it.label}
            {it.count != null && <span className={cn("num rounded-full px-1.5 text-[11px]", active ? "bg-surface-3 text-fg" : "bg-surface-2 text-fg-3")}>{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function LinkTabs({ items, value, className }: { items: (Item & { href: string })[]; value: string; className?: string }) {
  return (
    <nav className={cn("flex items-center gap-1 overflow-x-auto scroll-thin border-b border-line", className)}>
      {items.map((it) => {
        const active = it.key === value;
        return (
          <Link
            key={it.key}
            href={it.href}
            aria-current={active ? "page" : undefined}
            scroll={false}
            className={cn(
              "relative -mb-px inline-flex h-10 shrink-0 items-center gap-1.5 border-b-2 px-2.5 text-[13.5px] font-[600] transition-colors",
              active ? "border-main text-fg" : "border-transparent text-fg-3 hover:text-fg-2",
            )}
          >
            {it.label}
            {it.count != null && <span className="num rounded-full bg-surface-2 px-1.5 text-[11px] text-fg-3">{it.count}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

/** Segmented control for 2–4 options. */
export function Segmented({ items, value, onChange, className }: { items: { key: string; label: ReactNode }[]; value: string; onChange: (k: string) => void; className?: string }) {
  return (
    <div role="radiogroup" className={cn("inline-flex rounded-[10px] border border-line-strong bg-surface-2 p-0.5", className)}>
      {items.map((it) => (
        <button
          key={it.key}
          role="radio"
          type="button"
          aria-checked={it.key === value}
          onClick={() => onChange(it.key)}
          className={cn(
            "h-7 rounded-[8px] px-3 text-[12.5px] font-[600] transition-colors",
            it.key === value ? "bg-surface text-fg shadow-sm" : "text-fg-3 hover:text-fg-2",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
