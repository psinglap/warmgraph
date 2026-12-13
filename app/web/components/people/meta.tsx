import { Check } from "lucide-react";
import type { Tone } from "@/components/ui/Chip";
import type { MarketPerson, PersonType, RoleKind } from "@/lib/types-market";

export const ROLE: Record<RoleKind, { label: string; pill: string; tone: Tone; hint: string }> = {
  champion: { label: "Champion", pill: "Champions", tone: "ok", hint: "Uses it or a close alternative and hits a problem it solves" },
  advocate: { label: "Advocate", pill: "Advocates", tone: "lift", hint: "Writes, speaks or answers often on the topic" },
  buyer: { label: "Buyer", pill: "Buyers", tone: "warn", hint: "Owns the budget for this at their company" },
  user: { label: "User", pill: "Users", tone: "outline", hint: "Raised the problem in public" },
};

const KIND_LABEL: Record<string, string> = { github: "GitHub", linkedin: "LinkedIn", x: "X", site: "Site", blog: "Blog", talk: "Talk", podcast: "Podcast",
  devto: "dev.to", stack_overflow: "Stack Overflow", hn: "Hacker News", bluesky: "Bluesky" };

export const REL: Record<PersonType, { label: (product: string) => string; pill: string; tone: Tone; dot: string }> = {
  builder: { label: (p) => `Builds on ${p}`, pill: "Builders", tone: "ok", dot: "var(--ok)" },
  contributor: { label: () => "Contributor", pill: "Contributors", tone: "lift", dot: "var(--brand-lift)" },
  engineer: { label: () => "Engineer at a target", pill: "Engineers at targets", tone: "warn", dot: "var(--warn)" },
  alumni: { label: () => "Alum, can refer", pill: "Alumni", tone: "neutral", dot: "var(--d-team)" },
  voice: { label: () => "Voice", pill: "Voices", tone: "outline", dot: "var(--d-social)" },
  leader: { label: () => "Leader at a target", pill: "Leaders", tone: "neutral", dot: "var(--d-hire)" },
};

export function profileLinks(p: MarketPerson): { label: string; url: string; self?: boolean; search?: boolean }[] {
  const out: { label: string; url: string; self?: boolean; search?: boolean }[] = [];
  if (p.github_login) out.push({ label: "GitHub", url: `https://github.com/${p.github_login}` });
  if (p.linkedin_url) out.push({ label: "LinkedIn", url: p.linkedin_url, self: p.linkedin_mark === "self" });
  else if (p.linkedin_search) out.push({ label: "Search LinkedIn", url: p.linkedin_search, search: true });
  if (p.x_handle) out.push({ label: "X", url: `https://x.com/${p.x_handle.replace(/^@/, "")}` });
  if (p.bluesky) out.push({ label: "Bluesky", url: p.bluesky });
  if (p.site) out.push({ label: "Site", url: p.site });
  const have = new Set(out.map((l) => l.url.replace(/\/$/, "").toLowerCase()));
  for (const x of p.profiles ?? []) {
    const k = x.url.replace(/\/$/, "").toLowerCase();
    if (have.has(k) || (x.kind === "github" && p.github_login)) continue;
    have.add(k);
    out.push({ label: x.label && x.kind !== "github" && x.kind !== "linkedin" && x.kind !== "x" ? `${KIND_LABEL[x.kind] ?? x.kind}: ${x.label}` : KIND_LABEL[x.kind] ?? x.kind, url: x.url });
  }
  return out;
}

export function Profiles({ p }: { p: MarketPerson }) {
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-0.5 text-[12.5px]">
      {profileLinks(p).map((l) => (
        <a key={l.label} href={l.url} target="_blank" rel="noopener noreferrer" className={l.search ? "text-fg-3 hover:text-fg hover:underline" : "text-fg-2 hover:text-fg hover:underline"}>
          {l.label}
          {l.self && <Check className="ml-0.5 inline size-3 text-ok" aria-label="listed by the person" />}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ))}
    </div>
  );
}

/** Where a draft for this channel gets pasted: the person's profile on that platform. */
export function channelUrl(p: MarketPerson, channel: string): string | null {
  if (channel.startsWith("linkedin")) return p.linkedin_url ?? p.linkedin_search ?? null;
  if (channel === "x_reply") return p.x_handle ? `https://x.com/${p.x_handle.replace(/^@/, "")}` : null;
  if (channel === "github_comment") return p.what_they_did_url?.includes("github.com") ? p.what_they_did_url : p.github_login ? `https://github.com/${p.github_login}` : null;
  return null;
}
