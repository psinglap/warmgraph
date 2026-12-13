"use client";


import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

const control =
  "w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[13.5px] text-fg placeholder:text-fg-3 transition-colors hover:border-[color-mix(in_srgb,var(--border-strong)_60%,var(--text-3))] focus:border-fg-3 focus:outline-none focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60";

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(control, "h-9", className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 py-2 leading-relaxed", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select className={cn(control, "h-9 appearance-none pr-8")} {...rest}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" aria-hidden />
    </div>
  );
}

/** Label + control + hint. Pass a render function to receive the generated id for the control. */
export function Field({ label, hint, children, className, id: idProp }: { label: ReactNode; hint?: ReactNode; children: (id: string) => ReactNode; className?: string; id?: string }) {
  const auto = useId();
  const id = idProp ?? auto;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={id} className="block text-[12.5px] font-[600] text-fg">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-[12px] text-fg-3">{hint}</p>}
    </div>
  );
}
