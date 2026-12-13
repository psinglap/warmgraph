import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function Card({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("card", className)} {...rest} />;
}

export function CardHeader({ title, eyebrow, action, hint, className }: { title?: ReactNode; eyebrow?: ReactNode; action?: ReactNode; hint?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 px-5 pt-4 pb-3", className)}>
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1">{eyebrow}</div>}
        {title && <h2 className="text-[15px] font-[650] text-fg">{title}</h2>}
        {hint && <p className="mt-0.5 text-[12.5px] text-fg-2">{hint}</p>}
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

export function Eyebrow({ className, ...rest }: ComponentProps<"div">) {
  return <div className={cn("eyebrow", className)} {...rest} />;
}

export function PageHeader({ title, sub, actions, eyebrow }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="eyebrow mb-1.5">{eyebrow}</div>}
        <h1 className="text-[22px] font-[700] tracking-[-0.01em] text-fg">{title}</h1>
        {sub && <p className="mt-1 text-[13.5px] text-fg-2">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}
