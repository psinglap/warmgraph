import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export function EmptyState({ icon, title, children, action, className }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-12 text-center", className)}>
      {icon && <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-surface-2 text-fg-3">{icon}</div>}
      <div className="text-[14px] font-[650] text-fg">{title}</div>
      {children && <p className="mt-1 max-w-sm text-[13px] text-fg-2">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
