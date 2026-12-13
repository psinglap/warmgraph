"use client";

import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Panel({ title, hint, children, action, className }: { title: ReactNode; hint?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section className={cn("card", className)}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-[650]">{title}</h2>
          {hint && <p className="mt-0.5 text-[12.5px] text-fg-2">{hint}</p>}
        </div>
        {action}
      </div>
      <div className="px-5 py-5">{children}</div>
    </section>
  );
}

export function CopyBox({ value, label, big, mono = true }: { value: string; label: string; big?: boolean; mono?: boolean }) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1800);
    } catch {
      /* ignore */
    }
  };
  return (
    <div className="flex items-stretch gap-2">
      <code
        aria-label={label}
        className={cn(
          "min-w-0 flex-1 overflow-x-auto scroll-thin whitespace-pre rounded-[10px] border border-line-strong bg-surface-2 px-3 py-2 text-fg",
          mono && "font-mono",
          big ? "text-center text-[26px] font-[700] tracking-[0.18em]" : "text-[12.5px]",
        )}
      >
        {value}
      </code>
      <button
        type="button"
        onClick={copy}
        aria-label={`Copy ${label}`}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-[12.5px] font-[600] text-fg-2 hover:bg-surface-2 hover:text-fg"
      >
        {done ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
        {done ? "Copied" : "Copy"}
      </button>
    </div>
  );
}

export function StatusDot({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[12px] text-fg-2">
      <span className={cn("size-2 rounded-full", ok ? "bg-ok" : "bg-surface-3 ring-1 ring-line-strong")} aria-hidden />
      {label}
      <span className="sr-only">{ok ? "working" : "not working"}</span>
    </span>
  );
}
