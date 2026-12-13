import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Chip, type Tone } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import type { Fit, ProblemItem, Tier, TopicStage, UcResult } from "@/lib/types-market";

export const FIT: Record<Fit, { label: string; tone: Tone }> = {
  solved: { label: "Solved today", tone: "ok" },
  partly: { label: "Partly", tone: "lift" },
  not_fit: { label: "Not a fit", tone: "outline" },
};

export const LANE: Record<Tier, { label: string; tone: Tone }> = {
  pitch_now: { label: "Pitch now", tone: "ok" },
  design_partner: { label: "With a design partner", tone: "lift" },
  after_roadmap: { label: "After the roadmap", tone: "neutral" },
  alongside: { label: "Works alongside", tone: "outline" },
};

export const RESULT_LABEL: Record<UcResult, string> = { win: "Wins", contested: "Contested", lose: "Another system wins" };

export const TOPIC_STAGES: { key: TopicStage; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "ready_for_content", label: "Ready for content" },
  { key: "content_in_progress", label: "Content in progress" },
  { key: "in_review", label: "In review" },
  { key: "ready_to_go_live", label: "Ready to go live" },
  { key: "live", label: "Live" },
];

export const topicStageLabel = (s: string | null | undefined) => TOPIC_STAGES.find((x) => x.key === s)?.label ?? "No page yet";

export function StageChip({ stage }: { stage: TopicStage | null }) {
  if (!stage) return <Chip tone="outline">No page yet</Chip>;
  const tone: Tone = stage === "live" ? "ok" : stage === "ready_to_go_live" || stage === "in_review" ? "lift" : "neutral";
  return <Chip tone={tone}>{topicStageLabel(stage)}</Chip>;
}

/** Fit badge for a problem, lane for a use case, "New" for a page that came from live signals. */
export function FitChip({ item }: { item: Pick<ProblemItem, "kind" | "fit" | "tier"> }) {
  if (item.kind === "use_case" && item.tier) return <Chip tone={LANE[item.tier].tone}>{LANE[item.tier].label}</Chip>;
  if (item.fit) return <Chip tone={FIT[item.fit].tone}>{FIT[item.fit].label}</Chip>;
  return (
    <Chip tone="neutral" title="Added from live signals; not on the market map yet">
      From live signals
    </Chip>
  );
}

export const PROOF_KINDS = [
  { key: "blog", label: "Blog" },
  { key: "doc", label: "Doc" },
  { key: "code", label: "Code" },
] as const;

/** Blog / Doc / Code state: live (green), linked but not live (amber), missing (grey). */
export function ProofDots({ item }: { item: Pick<ProblemItem, "blog_url" | "blog_live" | "doc_url" | "doc_live" | "code_url" | "code_live"> }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      {PROOF_KINDS.map(({ key, label }) => {
        const url = item[`${key}_url`];
        const live = item[`${key}_live`];
        const state = live ? "live" : url ? "linked, not live yet" : "missing";
        return (
          <span key={key} className={cn("inline-flex items-center gap-1 text-[12px]", url ? "text-fg-2" : "text-fg-3")} title={`${label}: ${state}`}>
            <span className={cn("size-1.5 rounded-full", live ? "bg-ok" : url ? "bg-warn" : "bg-surface-3")} aria-hidden />
            {label}
            <span className="sr-only">: {state}</span>
          </span>
        );
      })}
    </span>
  );
}

export function Ext({ href, children, className }: { href: string | null | undefined; children: ReactNode; className?: string }) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cn("text-fg-2 underline-offset-2 hover:text-fg hover:underline", className)}>
      {children}
      <ExternalLink className="ml-0.5 inline size-3 align-[-1px]" aria-hidden />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
