import Link from "next/link";
import { CalendarDays, Map, Radio, UserPlus, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import type { CompanySource, SourceCounts } from "@/lib/types-companies";

export const SOURCE_META: Record<Exclude<CompanySource, "all">, { label: string; chip: string; icon: LucideIcon }> = {
  map: { label: "From the Live run", chip: "Live run", icon: Map },
  signal: { label: "From live signals", chip: "Live signal", icon: Radio },
  event: { label: "From events", chip: "Event", icon: CalendarDays },
  manual: { label: "Added by you", chip: "Added by you", icon: UserPlus },
};

/** crm.accounts.origin -> the source it's filed under. */
export function sourceOf(origin: string): Exclude<CompanySource, "all"> {
  return origin === "map" || origin === "signal" || origin === "event" ? origin : "manual";
}

/** Where companies came from. A row of links, so each view has its own URL (/accounts?source=event is the events view). */
export function SourceChips({ source, counts }: { source: CompanySource; counts: SourceCounts | null }) {
  const items: { key: CompanySource; label: string; icon?: LucideIcon }[] = [
    { key: "all", label: "All" },
    ...(Object.keys(SOURCE_META) as Exclude<CompanySource, "all">[]).map((k) => ({ key: k, label: SOURCE_META[k].label, icon: SOURCE_META[k].icon })),
  ];
  return (
    <nav aria-label="Where companies came from" className="flex flex-wrap gap-1.5">
      {items.map(({ key, label, icon: Icon }) => {
        const active = key === source;
        return (
          <Link
            key={key}
            href={key === "all" ? "/accounts" : `/accounts?source=${key}`}
            aria-current={active ? "page" : undefined}
            scroll={false}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-[600] transition-colors",
              active ? "border-main bg-main text-on-main" : "border-line-strong bg-surface text-fg-2 hover:text-fg",
            )}
          >
            {Icon && <Icon className="size-3.5" aria-hidden />}
            {label}
            {counts && <span className={cn("num text-[11px] font-[550]", active ? "opacity-80" : "text-fg-3")}>{counts[key] ?? 0}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
