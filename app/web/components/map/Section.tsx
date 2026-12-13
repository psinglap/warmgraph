import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { cn } from "@/lib/cn";

/** A numbered map section in the skills' format: eyebrow "01 · USAGE AND ADOPTION", a positive headline, then the visual. */
export function Section({ id, no, eyebrow, title, sub, children, className }: { id: string; no?: string; eyebrow: string; title: ReactNode; sub?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={cn("card scroll-mt-6 px-4 py-5 sm:px-6 sm:py-6", className)}>
      <div className="eyebrow mb-1.5">{no ? `${no} · ${eyebrow}` : eyebrow}</div>
      <h2 id={`${id}-title`} className="max-w-3xl text-[19px] font-[650] leading-snug tracking-[-0.01em] text-fg sm:text-[21px]">
        {title}
      </h2>
      {sub && <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-fg-2">{sub}</p>}
      <div className="mt-5 min-w-0">{children}</div>
    </section>
  );
}

/** "i" popover: the source of a number or chart, on click (never a footnote). */
export function Info({ children, url, label, date, className, align = "left" }: { children?: ReactNode; url?: string | null; label?: string | null; date?: string | null; className?: string; align?: "left" | "right" }) {
  if (!children && !url) return null;
  return (
    <details className={cn("group relative inline-block align-middle", className)}>
      <summary
        aria-label="Source"
        className="ml-1 inline-flex size-4 cursor-pointer list-none items-center justify-center rounded-full border border-line-strong text-[10px] font-[700] text-fg-3 hover:border-fg-3 hover:text-fg-2 group-open:border-fg-3 group-open:text-fg [&::-webkit-details-marker]:hidden"
      >
        i
      </summary>
      <div
        className={cn(
          "absolute top-6 z-30 w-[min(280px,80vw)] rounded-[10px] border border-line bg-surface p-3 text-left text-[12px] font-[450] normal-case leading-relaxed tracking-normal text-fg-2 shadow-lg",
          align === "right" ? "right-0" : "left-0",
        )}
      >
        {children && <div className="text-fg">{children}</div>}
        {(label || date) && <div className="mt-1 text-[11px] text-fg-3">{[label, date].filter(Boolean).join(" · ")}</div>}
        {url && <ExtLink href={url} className="mt-1.5 block break-all">{url.replace(/^https?:\/\/(www\.)?/, "")}</ExtLink>}
      </div>
    </details>
  );
}

export function ExtLink({ href, children, className, icon }: { href: string | null | undefined; children: ReactNode; className?: string; icon?: boolean }) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("text-fg-2 underline-offset-2 hover:text-fg hover:underline", className)}>
      {children}
      {icon && <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden />}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

/** Values from research can be text or lists; show either. */
export function Rich({ value }: { value: unknown }) {
  if (value == null || value === "") return null;
  if (Array.isArray(value)) {
    return (
      <ul className="list-disc space-y-0.5 pl-4">
        {value.map((v, i) => (
          <li key={i}>{typeof v === "string" ? v : JSON.stringify(v)}</li>
        ))}
      </ul>
    );
  }
  if (typeof value === "object") return <span>{JSON.stringify(value)}</span>;
  return <span className="whitespace-pre-line">{String(value)}</span>;
}
