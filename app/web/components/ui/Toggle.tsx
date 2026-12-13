"use client";

import { cn } from "@/lib/cn";

export function Toggle({ checked, onChange, label, disabled, className, showLabel }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; className?: string; showLabel?: boolean }) {
  return (
    <label className={cn("inline-flex items-center gap-2", disabled && "opacity-60", className)}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={showLabel ? undefined : label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors", checked ? "bg-main" : "bg-surface-3")}
      >
        <span className={cn("inline-block size-4 rounded-full bg-surface shadow transition-transform", checked ? "translate-x-[18px]" : "translate-x-0.5")} />
      </button>
      {showLabel && <span className="text-[13px] text-fg">{label}</span>}
    </label>
  );
}
