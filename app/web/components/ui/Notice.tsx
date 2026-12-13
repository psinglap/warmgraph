import Link from "next/link";
import { AlertTriangle, Info, Sparkles, XCircle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "warn" | "crit" | "ai";

const tones: Record<Tone, string> = {
  info: "border-line bg-surface-2 text-fg-2",
  ai: "border-line bg-surface-2 text-fg-2",
  warn: "border-[color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color-mix(in_srgb,var(--warn)_7%,transparent)] text-fg",
  crit: "border-[color-mix(in_srgb,var(--crit)_30%,transparent)] bg-[color-mix(in_srgb,var(--crit)_6%,transparent)] text-fg",
};
const icons: Record<Tone, ReactNode> = {
  info: <Info className="size-4 text-fg-3" />,
  ai: <Sparkles className="size-4 text-lift" />,
  warn: <AlertTriangle className="size-4 text-warn" />,
  crit: <XCircle className="size-4 text-crit" />,
};

export function Notice({ tone = "info", children, action, className }: { tone?: Tone; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div role={tone === "crit" ? "alert" : "status"} className={cn("flex items-start gap-2.5 rounded-[12px] border px-3.5 py-2.5 text-[13px]", tones[tone], className)}>
      <span className="mt-[1px] shrink-0">{icons[tone]}</span>
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

/** Calm inline notice for "no AI model connected" (409 from AI endpoints) and other API messages. */
export function ApiNotice({ error, className }: { error: { message: string; noModel?: boolean } | null; className?: string }) {
  if (!error) return null;
  if (error.noModel) {
    return (
      <Notice tone="ai" className={className}>
        {error.message}{" "}
        <Link href="/settings?tab=connections" className="font-[600] text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg">
          Open Settings → Connections
        </Link>
      </Notice>
    );
  }
  return (
    <Notice tone="warn" className={className}>
      {error.message}
    </Notice>
  );
}
