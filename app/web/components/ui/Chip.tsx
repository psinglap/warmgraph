import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type Tone = "neutral" | "ok" | "warn" | "crit" | "lift" | "new" | "outline";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-2 text-fg-2",
  outline: "border border-line-strong text-fg-2",
  ok: "bg-[color-mix(in_srgb,var(--ok)_12%,transparent)] text-ok",
  warn: "bg-[color-mix(in_srgb,var(--warn)_13%,transparent)] text-warn",
  crit: "bg-[color-mix(in_srgb,var(--crit)_11%,transparent)] text-crit",
  lift: "bg-[color-mix(in_srgb,var(--brand-lift)_12%,transparent)] text-lift",
  new: "bg-accent text-on-accent",
};

export function Chip({
  tone = "neutral",
  children,
  className,
  dot,
  onRemove,
  title,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
  dot?: string;
  onRemove?: () => void;
  title?: string;
}) {
  return (
    <span title={title} className={cn("inline-flex max-w-full items-center gap-1.5 rounded-full px-2 py-[2px] text-[11.5px] font-[550] leading-[18px]", tones[tone], className)}>
      {dot && <span className="size-1.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />}
      <span className="truncate">{children}</span>
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${typeof children === "string" ? children : ""}`} className="-mr-1 rounded-full p-0.5 opacity-60 hover:opacity-100">
          <X className="size-3" />
        </button>
      )}
    </span>
  );
}

export function RelevanceChip({ value }: { value: string | null | undefined }) {
  if (!value) return null;
  const tone: Tone = value === "high" ? "lift" : value === "medium" ? "neutral" : "outline";
  return <Chip tone={tone}>{value === "high" ? "High fit" : value === "medium" ? "Medium fit" : "Low fit"}</Chip>;
}

export function NewMarker({ className }: { className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full bg-accent ring-2 ring-[color-mix(in_srgb,var(--accent)_30%,transparent)]", className)} aria-label="New" />;
}

/** Filter chip: a pressed/unpressed toggle with an optional count. */
export function FilterChip({ active, onClick, children, count, dot }: { active: boolean; onClick: () => void; children: ReactNode; count?: number; dot?: string }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-[550] transition-colors",
        active ? "border-main bg-main text-on-main" : "border-line-strong bg-surface text-fg-2 hover:text-fg",
      )}
    >
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} aria-hidden />}
      {children}
      {count != null && <span className={cn("num text-[11px]", active ? "opacity-80" : "text-fg-3")}>{count}</span>}
    </button>
  );
}
