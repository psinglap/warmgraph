import { ExternalLink, Radio } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, RelevanceChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { fmtDate } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { CompanySignal } from "@/lib/types-companies";
import { ProfileLinks, signalKind } from "./companyBits";

/** Every public signal from this company: where, what was said, who said it (with their profiles), and what it matched. */
export function SignalsTimeline({ name, signals }: { name: string; signals: CompanySignal[] }) {
  return (
    <Card>
      <CardHeader eyebrow="Signals" title={signals.length ? `${signals.length} public signal${signals.length === 1 ? "" : "s"}` : "Signals"} hint="What people here said in public, found live by the signals run." />
      {signals.length === 0 ? (
        <EmptyState className="py-6" icon={<Radio className="size-4" />} title="No signals yet">
          When someone at {name} posts about a problem you solve, it shows up here with who said it.
        </EmptyState>
      ) : (
        <ol className="relative mx-5 mb-5 space-y-5 border-l border-line pl-5">
          {signals.map((s) => (
            <li key={s.id} className="relative">
              <span className="absolute -left-[26px] top-1.5 flex size-2.5 items-center justify-center rounded-full bg-surface ring-2 ring-[var(--surface)]">
                <PlatformDot platform={s.platform} />
              </span>
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-fg-3">
                <span className="font-[600] text-fg-2">{platformLabel(s.platform)}</span>
                <Chip>{signalKind(s)}</Chip>
                <time dateTime={s.posted_at ?? s.found_at}>{fmtDate(s.posted_at ?? s.found_at, { month: "short", day: "numeric", year: "numeric" })}</time>
                <RelevanceChip value={s.relevance} />
                {s.status === "engaged" && <Chip tone="ok">Engaged</Chip>}
              </div>
              <div className="mt-1 text-[13.5px] font-[600] leading-snug text-fg">
                {s.link ? (
                  <a href={s.link} target="_blank" rel="noopener noreferrer" className="hover:underline">
                    {s.title} <ExternalLink className="inline size-3 text-fg-3" aria-hidden />
                  </a>
                ) : (
                  s.title
                )}
              </div>
              {s.excerpt && <p className="mt-1 line-clamp-3 text-[12.5px] leading-relaxed text-fg-2">{s.excerpt}</p>}
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                {(s.person_name || s.author) && (
                  <span className="inline-flex flex-wrap items-center gap-x-2 text-fg-2">
                    <span>
                      By <span className="font-[600] text-fg">{s.person_name ?? s.author}</span>
                    </span>
                    <ProfileLinks p={{ github_login: s.person_github, linkedin_url: s.person_linkedin, x_handle: s.person_x, site: null }} />
                  </span>
                )}
                {s.engagement_text && <span className="text-fg-3">{s.engagement_text}</span>}
              </div>
              {s.tags.length > 0 && (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {s.tags.map((t) => (
                    <Chip key={t.tag} tone="lift" title={t.phrase ? `Matched “${t.phrase}”` : undefined}>
                      {t.tag}
                      {t.phrase ? ` · “${t.phrase}”` : ""}
                    </Chip>
                  ))}
                </div>
              )}
              {s.why && <p className="mt-1 text-[12px] text-fg-3">{s.why}</p>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
