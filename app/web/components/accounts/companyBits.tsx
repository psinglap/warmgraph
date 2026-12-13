import { Chip } from "@/components/ui/Chip";
import { platformLabel } from "@/lib/platforms";
import type { PersonBrief } from "@/lib/types-companies";
import { SOURCE_META, sourceOf } from "./SourceChips";

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

const SIGNAL_TYPE: Record<string, string> = {
  job_post: "Job post", funding: "Funding", news: "News", eng_blog: "Eng blog", talk: "Talk", migration: "Migration",
  github_issue: "GitHub issue", mention: "Mention", launch: "Launch", pricing: "Pricing", outage: "Outage", event: "Event",
};
const PLATFORM_KIND: Record<string, string> = {
  github: "GitHub issue", stack_overflow: "SO question", reddit: "Reddit post", hacker_news: "HN post", devto: "dev.to post",
  x: "X post", linkedin: "LinkedIn post", youtube: "Video",
};

export function SourceChip({ origin }: { origin: string }) {
  const m = SOURCE_META[sourceOf(origin)];
  const Icon = m.icon;
  return (
    <Chip tone="outline">
      <span className="inline-flex items-center gap-1">
        <Icon className="size-3" aria-hidden /> {m.chip}
      </span>
    </Chip>
  );
}

export function signalKind(s: { signal_type: string | null; platform: string }) {
  return (s.signal_type && SIGNAL_TYPE[s.signal_type]) || PLATFORM_KIND[s.platform] || platformLabel(s.platform);
}

export function ProfileLinks({ p, className }: { p: Pick<PersonBrief, "github_login" | "linkedin_url" | "x_handle" | "site">; className?: string }) {
  const links: [string, string][] = [];
  if (p.github_login) links.push(["GitHub", `https://github.com/${p.github_login}`]);
  if (p.linkedin_url) links.push(["LinkedIn", p.linkedin_url]);
  if (p.x_handle) links.push(["X", `https://x.com/${p.x_handle.replace(/^@/, "")}`]);
  if (p.site) links.push([/stackoverflow\.com/.test(p.site) ? "Stack Overflow" : /reddit\.com/.test(p.site) ? "Reddit" : /ycombinator/.test(p.site) ? "HN" : "Site", p.site]);
  if (!links.length) return null;
  return (
    <span className={className ?? "flex flex-wrap gap-x-2 text-[11.5px]"}>
      {links.map(([label, href]) => (
        <a key={label} href={href} {...ext} className="font-[600] text-fg-3 hover:text-fg">
          {label}
        </a>
      ))}
    </span>
  );
}
