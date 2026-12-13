import type { Post } from "@/lib/types";
import type { CardKey, LinksTo, PostType, PublishMethod, ThreadStatus, TopicStage } from "@/lib/types-content";

/** X counts every URL as 23 characters. */
export function xLength(text: string): number {
  return text.replace(/https?:\/\/\S+/g, "x".repeat(23)).length;
}

export function postDate(p: Pick<Post, "publish_at" | "published_at" | "due_date">): string | null {
  return p.publish_at ?? p.published_at ?? (p.due_date ? `${p.due_date}T12:00:00` : null);
}

export function gateLabel(p: Pick<Post, "gate" | "is_clear" | "gate_asset_title">): string {
  if (p.is_clear) return "Clear to go live";
  return p.gate_asset_title ? `Waiting on ${p.gate_asset_title}` : p.gate.replace(/^⛔\s*/, "").replace(/^waiting/, "Waiting");
}

/** <input type="datetime-local"> value for an ISO string, in local time. */
export function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export const POST_PLATFORMS = ["linkedin", "x", "reddit", "hacker_news", "devto", "hashnode", "stack_overflow", "youtube", "github", "web"] as const;

export const CARD_LABEL: Record<CardKey, string> = {
  blog: "Blog", docs: "Docs", github: "GitHub", x: "X", linkedin: "LinkedIn page", reddit: "Reddit",
  hacker_news: "Hacker News", stack_overflow: "Stack Overflow", devto: "dev.to / Hashnode", youtube: "YouTube",
};

/** Platform + kind of post a channel card creates. */
export const CARD_PLATFORM: Record<CardKey, { platform: string; asset_type: string }> = {
  blog: { platform: "web", asset_type: "blog" }, docs: { platform: "web", asset_type: "doc" }, github: { platform: "github", asset_type: "code" },
  x: { platform: "x", asset_type: "post" }, linkedin: { platform: "linkedin", asset_type: "post" }, reddit: { platform: "reddit", asset_type: "post" },
  hacker_news: { platform: "hacker_news", asset_type: "post" }, stack_overflow: { platform: "stack_overflow", asset_type: "post" },
  devto: { platform: "devto", asset_type: "blog" }, youtube: { platform: "youtube", asset_type: "video" },
};

/** Playbook rules use these platforms for each card. */
export const CARD_RULES_PLATFORM: Record<CardKey, string> = {
  blog: "web", docs: "web", github: "github", x: "x", linkedin: "linkedin", reddit: "reddit", hacker_news: "hacker_news",
  stack_overflow: "stack_overflow", devto: "devto", youtube: "youtube",
};

export function rulesPlatformFor(platform: string): string {
  return platform === "hashnode" ? "devto" : platform;
}

export const METHOD_LABEL: Record<PublishMethod, string> = { auto: "Auto", one_click: "One-click", manual: "Manual", website: "Website" };
export const METHOD_HINT: Record<PublishMethod, string> = {
  auto: "Warmgraph posts it at the publish time, once approved.",
  one_click: "You post it from a prefilled link.",
  manual: "You post it yourself, then paste the link.",
  website: "Goes live on your own site.",
};

export const LINKS_TO_LABEL: Record<LinksTo, string> = { blog: "Blog", doc: "Doc", code: "Code" };
export const POST_TYPE_LABEL: Record<PostType, string> = { text: "Text", image: "Image", carousel: "Carousel (PDF)", video: "Video", link_preview: "Link preview" };

export const TOPIC_STAGES: { key: TopicStage; label: string; hint: string }[] = [
  { key: "draft", label: "Draft", hint: "Not started" },
  { key: "ready_for_content", label: "Ready for content", hint: "Proof is there; content can start" },
  { key: "content_in_progress", label: "Content in progress", hint: "Blog, code and posts being made" },
  { key: "in_review", label: "In review", hint: "Waiting on a yes" },
  { key: "ready_to_go_live", label: "Ready to go live", hint: "Approved; waiting on the links" },
  { key: "live", label: "Live", hint: "Blog is live" },
];
export const stageLabel = (s: string) => TOPIC_STAGES.find((x) => x.key === s)?.label ?? s;

export const THREAD_STATUSES: { key: ThreadStatus; label: string }[] = [
  { key: "waiting_for_blog", label: "Waiting for blog" },
  { key: "to_review", label: "To review" },
  { key: "changes_needed", label: "Changes needed" },
  { key: "approved", label: "Approved" },
  { key: "posted", label: "Posted" },
  { key: "skipped", label: "Skipped" },
];
export const threadStatusLabel = (s: string) => THREAD_STATUSES.find((x) => x.key === s)?.label ?? s;

export const FIT_LABEL: Record<string, string> = {
  solved: "Solved", partly: "Partly solved", not_fit: "Not a fit", pitch_now: "Pitch now", design_partner: "Design partner",
  after_roadmap: "After roadmap", alongside: "Alongside",
};

/** The post statuses in the order a post moves through them. */
export const STATUS_FLOW = ["draft", "in_review", "changes_needed", "ready", "scheduled", "published"] as const;
export const STATUS_FLOW_LABEL: Record<string, string> = {
  idea: "Idea", draft: "Draft", in_review: "In review", changes_needed: "Changes needed", ready: "Ready to go live",
  scheduled: "Scheduled", published: "Published", failed: "Failed",
};

export function compact(n: number | null | undefined): string {
  if (!n) return "0";
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}
