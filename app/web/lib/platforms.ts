import type { MessageChannel, Platform } from "./types";

type Meta = { label: string; color: string; short: string };

/** Muted dot colours only; never fills. */
export const PLATFORMS: Record<Platform, Meta> = {
  x: { label: "X", short: "X", color: "#5b5566" },
  linkedin: { label: "LinkedIn", short: "LI", color: "#4c7ef3" },
  reddit: { label: "Reddit", short: "RD", color: "#e8833a" },
  hacker_news: { label: "Hacker News", short: "HN", color: "#d9822b" },
  stack_overflow: { label: "Stack Overflow", short: "SO", color: "#c9902e" },
  github: { label: "GitHub", short: "GH", color: "#8e56d6" },
  devto: { label: "dev.to", short: "DEV", color: "#3d8a7a" },
  hashnode: { label: "Hashnode", short: "HN", color: "#4f6bd8" },
  youtube: { label: "YouTube", short: "YT", color: "#de4c5a" },
  rss: { label: "RSS", short: "RSS", color: "#b4761a" },
  luma: { label: "Luma", short: "LU", color: "#de4c8a" },
  web: { label: "Web", short: "WEB", color: "#22a06b" },
  email: { label: "Email", short: "@", color: "#7c3a88" },
};

export const PLATFORM_ORDER: Platform[] = [
  "x", "linkedin", "reddit", "hacker_news", "stack_overflow", "github", "devto", "hashnode", "youtube", "rss", "luma", "web", "email",
];

export function platformLabel(p: string | null | undefined): string {
  if (!p) return "";
  return PLATFORMS[p as Platform]?.label ?? p.replace(/_/g, " ");
}

export function platformColor(p: string | null | undefined): string {
  return PLATFORMS[p as Platform]?.color ?? "var(--text-3)";
}

export const CHANNEL_LABELS: Record<MessageChannel, string> = {
  email: "Email",
  linkedin_note: "LinkedIn note",
  linkedin_comment: "LinkedIn comment",
  x_reply: "Reply on X",
  reddit_comment: "Reddit comment",
  hn_comment: "Hacker News comment",
  so_answer: "Stack Overflow answer",
  github_comment: "GitHub comment",
  devto_comment: "dev.to comment",
  youtube_comment: "YouTube comment",
};

export function channelLabel(c: string | null | undefined): string {
  if (!c) return "";
  return CHANNEL_LABELS[c as MessageChannel] ?? c.replace(/_/g, " ");
}

export const TAG_GROUPS: { key: string; label: string; hint: string }[] = [
  { key: "us", label: "About us", hint: "Mentions of your company or product" },
  { key: "pain", label: "Pains", hint: "Problems your product solves" },
  { key: "switching", label: "Switching", hint: "People moving away from a competitor" },
  { key: "use_case", label: "Use cases", hint: "Jobs people are trying to get done" },
  { key: "tech", label: "Tech", hint: "Stack and tooling talk" },
  { key: "moment", label: "Moments", hint: "Launches, outages, funding and other timely moments" },
  { key: "adjacent", label: "Adjacent market", hint: "Nearby markets where the product helps, matched on their own words" },
];

export function groupLabel(g: string): string {
  return TAG_GROUPS.find((x) => x.key === g)?.label ?? g;
}

export const STAGES: { key: string; label: string }[] = [
  { key: "to_reach", label: "To reach" },
  { key: "reached", label: "Reached" },
  { key: "replied", label: "Replied" },
  { key: "meeting", label: "Meeting" },
  { key: "not_now", label: "Not now" },
];

export function stageLabel(s: string): string {
  return STAGES.find((x) => x.key === s)?.label ?? s;
}

export const POST_STATUSES: { key: string; label: string }[] = [
  { key: "idea", label: "Ideas" },
  { key: "draft", label: "Draft" },
  { key: "in_review", label: "In review" },
  { key: "changes_needed", label: "Changes needed" },
  { key: "ready", label: "Ready" },
  { key: "scheduled", label: "Scheduled" },
  { key: "published", label: "Published" },
  { key: "failed", label: "Failed" },
];

export function postStatusLabel(s: string): string {
  return POST_STATUSES.find((x) => x.key === s)?.label ?? s;
}
