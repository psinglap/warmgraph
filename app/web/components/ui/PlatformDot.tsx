import { platformColor, platformLabel } from "@/lib/platforms";
import { cn } from "@/lib/cn";

export function PlatformDot({ platform, withLabel, className }: { platform: string; withLabel?: boolean; className?: string }) {
  const label = platformLabel(platform);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12px] text-fg-2", className)} title={label}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: platformColor(platform) }} aria-hidden />
      {withLabel ? <span>{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}
