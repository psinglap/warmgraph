"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, Building2, GitBranch, Radio, TrendingUp, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate, fmtNum, timeAgo } from "@/lib/format";
import type { ProblemDetail, ThreadRow, TopicStage } from "@/lib/types-market";
import { Ext, FIT, FitChip, LANE, RESULT_LABEL, TOPIC_STAGES } from "./meta";
import { ProofPanel } from "./ProofPanel";

const stripUnit = (s: string | null | undefined, fallback: string) => (s ? s.replace(/\s*\(.*?\)\s*$/, "") : fallback);
const SOURCE: Record<string, string> = { github: "GitHub issues", stack_overflow: "Stack Overflow questions", hacker_news: "Hacker News", reddit: "Reddit" };

const THREAD: Record<ThreadRow["status"], { label: string; tone: Tone }> = {
  waiting_for_blog: { label: "Waiting for the blog", tone: "outline" },
  to_review: { label: "To review", tone: "lift" },
  changes_needed: { label: "Changes needed", tone: "warn" },
  approved: { label: "Approved", tone: "ok" },
  posted: { label: "Posted", tone: "ok" },
  skipped: { label: "Skipped", tone: "neutral" },
};

export function ProblemDetailView({ item: it }: { item: ProblemDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [stage, setStage] = useState<TopicStage | "">(it.stage ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const product = it.product || "the product";
  const isUc = it.kind === "use_case";
  const noun = isUc ? "use case" : "problem";

  const changeStage = async (v: TopicStage) => {
    const before = stage;
    setStage(v);
    setError(null);
    try {
      const r = await wg<{ drafts: { written?: number } | null }>(`hub/topics/${it.topic_id}`, { method: "PATCH", body: { stage: v } });
      toast(`Moved to ${TOPIC_STAGES.find((s) => s.key === v)?.label}${r.drafts?.written ? ` · ${r.drafts.written} thread drafts written` : ""}`);
      router.refresh();
    } catch (e) {
      setStage(before);
      setError(toNotice(e));
    }
  };

  const track = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg(`market/problems/${it.id}/track`, { body: {} });
      toast(`This ${noun} has its own page now`);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Link href="/problems" className="mb-4 inline-flex items-center gap-1 text-[12.5px] font-[600] text-fg-3 hover:text-fg-2">
        <ArrowLeft className="size-3.5" aria-hidden /> Problems
      </Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[22px] font-[700] tracking-[-0.01em]">{it.name}</h1>
          {it.summary && <p className="mt-1 max-w-[70ch] text-[13.5px] text-fg-2">{it.summary}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <FitChip item={it} />
            {it.items > 0 && <Chip tone="neutral">{it.items} {it.items === 1 ? "issue" : "issues"} in this pattern</Chip>}
            {it.signals_14d > 0 && (
              <Chip tone={it.rising ? "lift" : "neutral"} title={`${it.last_7d} this week, ${it.prev_7d} the week before`}>
                {it.rising && <TrendingUp className="mr-1 inline size-3" aria-hidden />}
                {it.signals_14d} live {it.signals_14d === 1 ? "signal" : "signals"} in 14 days
              </Chip>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          {it.topic_id ? (
            <>
              <label className="sr-only" htmlFor="topic-stage">
                Stage
              </label>
              <Select id="topic-stage" className="w-52" value={stage} onChange={(e) => changeStage(e.target.value as TopicStage)}>
                {TOPIC_STAGES.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </Select>
            </>
          ) : (
            <Button variant="primary" loading={busy} onClick={track}>
              Give it a page
            </Button>
          )}
        </div>
      </header>
      <ApiNotice error={error} className="mb-4" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          {isUc ? <UseCaseCard it={it} product={product} /> : <FaceCard it={it} />}
          {!isUc && <OftenCard it={it} />}
          {!isUc && <AnswerCard it={it} product={product} />}
          <SignalsCard it={it} />
          <ThreadsCard it={it} noun={noun} />
        </div>
        <div className="space-y-5">
          <WriteCard it={it} />
          <WhoCard it={it} />
          <ProofPanel item={it} />
          {it.candidate && (
            <Card>
              <CardHeader eyebrow="Where it came from" title="Rising from live signals" hint={it.candidate.reason ?? undefined} />
              {it.candidate.phrases.length > 0 && <p className="px-5 pb-4 text-[12.5px] text-fg-2">Matched: {it.candidate.phrases.join(", ")}</p>}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/** The blog and GitHub use case suggested for this problem (the content agents write them as drafts). */
function WriteCard({ it }: { it: ProblemDetail }) {
  if (it.fit === "not_fit" || (!it.blog_title && !it.repo_name)) return null;
  return (
    <Card>
      <CardHeader eyebrow="Write for it" title="Blog and GitHub use case" hint="Suggested from the pattern. Link them below once they exist; every post and thread follows." />
      <div className="space-y-3 px-5 pb-5">
        {it.blog_title && (
          <div className="flex gap-2.5">
            <BookOpen className="mt-0.5 size-4 shrink-0 text-fg-3" aria-hidden />
            <div className="min-w-0">
              <div className="text-[11px] font-[600] text-fg-3">Blog</div>
              <div className="text-[13.5px] font-[650] leading-snug">{it.blog_title}</div>
              {it.blog_angle && <p className="text-[12.5px] text-fg-2">{it.blog_angle}</p>}
            </div>
          </div>
        )}
        {it.repo_name && (
          <div className="flex gap-2.5">
            <GitBranch className="mt-0.5 size-4 shrink-0 text-fg-3" aria-hidden />
            <div className="min-w-0">
              <div className="text-[11px] font-[600] text-fg-3">GitHub use case</div>
              <div className="font-mono text-[13px] font-[650]">{it.repo_name}</div>
              {it.repo_idea && <p className="text-[12.5px] text-fg-2">{it.repo_idea}</p>}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

/** The people and companies behind the pattern's signals. */
function WhoCard({ it }: { it: ProblemDetail }) {
  const people = it.people_list ?? [];
  const companies = it.company_list ?? [];
  if (!people.length && !companies.length) return null;
  return (
    <Card>
      <CardHeader eyebrow="Who raises it" title={`${people.length} people · ${companies.length} companies`} />
      <div className="space-y-3 px-5 pb-5 text-[13px]">
        {companies.length > 0 && (
          <ul className="space-y-1">
            {companies.map((a) => (
              <li key={a.id} className="flex items-baseline gap-2">
                <Building2 className="size-3.5 shrink-0 self-center text-fg-3" aria-hidden />
                <Link href={`/accounts/${a.id}`} className="font-[600] hover:underline">
                  {a.name}
                </Link>
                {a.why_now && <span className="truncate text-[12px] text-fg-3">{a.why_now}</span>}
              </li>
            ))}
          </ul>
        )}
        {people.length > 0 && (
          <ul className="space-y-1">
            {people.map((p) => (
              <li key={p.id} className="flex items-baseline gap-2">
                <Users className="size-3.5 shrink-0 self-center text-fg-3" aria-hidden />
                <Link href={`/people?person=${p.id}`} className="font-[600] hover:underline">
                  {p.full_name}
                </Link>
                <span className="truncate text-[12px] text-fg-3">{[p.title, p.company_name, p.role_kind].filter(Boolean).join(" · ")}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function Block({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === "" || children === false) return null;
  return (
    <div>
      <div className="mb-0.5 text-[11.5px] font-[650] text-fg-2">{label}</div>
      <div className="text-[13px] text-fg">{children}</div>
    </div>
  );
}

function FaceCard({ it }: { it: ProblemDetail }) {
  const ex = it.pain?.exemplars ?? [];
  const cand = it.candidate?.examples ?? [];
  return (
    <Card>
      <CardHeader eyebrow="The pattern" title="The issues behind it" hint={it.pain?.volume_note ?? undefined} />
      {ex.length === 0 && cand.length === 0 ? (
        <p className="px-5 pb-4 text-[13px] text-fg-3">No examples yet. The market map adds example issues; live signals below show what people are saying now.</p>
      ) : (
        <ul className="space-y-1.5 px-5 pb-4">
          {ex.map((e, i) => (
            <li key={i} className="text-[13px]">
              <Ext href={e.url} className="text-fg">
                {e.title || e.url.replace(/^https?:\/\//, "")}
              </Ext>
              <span className="ml-2 text-[12px] text-fg-3">{[e.source, e.author, e.date ? fmtDate(e.date, { month: "short", year: "numeric" }) : null].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
          {cand.map((e) => (
            <li key={e.id} className="flex items-center gap-2 text-[13px]">
              <PlatformDot platform={e.platform} />
              <Ext href={e.url} className="text-fg">
                {e.title}
              </Ext>
              <span className="text-[12px] text-fg-3">{timeAgo(e.found_at)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OftenCard({ it }: { it: ProblemDetail }) {
  const counts = it.pain?.counts ?? [];
  if (!counts.length) return null;
  const sources = [...new Set(counts.map((c) => c.source))];
  const years = [...new Set(counts.map((c) => c.year))].sort();
  const max = Math.max(1, ...counts.map((c) => c.count));
  return (
    <Card>
      <CardHeader eyebrow="How often" title="How often it comes up in public" hint="Counted by the market map from GitHub issues and Stack Overflow questions." />
      <div className="grid gap-4 px-5 pb-5 sm:grid-cols-2">
        {sources.map((s) => {
          const total = counts.filter((c) => c.source === s).reduce((a, c) => a + c.count, 0);
          return (
            <div key={s} className="rounded-[12px] border border-line p-3.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-[650]">{SOURCE[s] ?? s}</span>
                <span className="num text-[18px] font-[650]">{fmtNum(total)}</span>
              </div>
              <div className="mt-3 flex items-end gap-2" aria-label={`${SOURCE[s] ?? s} by year`}>
                {years.map((y) => {
                  const v = counts.find((c) => c.source === s && c.year === y)?.count ?? 0;
                  return (
                    <div key={y} className="flex flex-1 flex-col items-center gap-0.5">
                      <span className="num text-[10.5px] text-fg-2">{fmtNum(v)}</span>
                      <span className="w-full max-w-8 rounded-t-sm" style={{ height: `${Math.max(2, (v / max) * 48)}px`, background: s === "github" ? "var(--ok)" : "var(--d-social)" }} aria-hidden />
                      <span className="num text-[10.5px] text-fg-3">{y}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function AnswerCard({ it, product }: { it: ProblemDetail; product: string }) {
  const p = it.pain;
  return (
    <Card>
      <CardHeader eyebrow={`${product}'s answer`} title={p ? FIT[p.fit].label : "Not on the market map yet"} />
      <div className="space-y-3 px-5 pb-5">
        {p ? (
          <>
            <Block label={`How ${product} answers it`}>{p.our_answer}</Block>
            <Block label="Why this fit">{p.fit_reason}</Block>
            <Block label="Proof to build">{p.proof}</Block>
            <Block label="Where to engage">{p.where_to_engage}</Block>
          </>
        ) : (
          <p className="text-[13px] text-fg-2">{it.core_message || "Write the core message on the page, or let the next map run place it."}</p>
        )}
      </div>
    </Card>
  );
}

function UseCaseCard({ it, product }: { it: ProblemDetail; product: string }) {
  const u = it.use_case;
  if (!u) {
    return (
      <Card>
        <CardHeader eyebrow="Use case" title={it.name} hint={it.core_message ?? "Added from live signals; the next map run can place it on the use-case chart."} />
      </Card>
    );
  }
  return (
    <Card>
      <CardHeader eyebrow={`How ${product} solves it`} title={u.job || it.name} action={<Chip tone={u.result === "win" ? "ok" : u.result === "contested" ? "lift" : "outline"}>{RESULT_LABEL[u.result]}</Chip>} />
      <div className="grid gap-x-6 gap-y-3 px-5 pb-5 sm:grid-cols-2">
        <Block label={stripUnit(it.axis_x_label, "Budget")}>{u.axis_x_text}</Block>
        <Block label={stripUnit(it.axis_y_label, "Retention")}>{u.axis_y_text}</Block>
        <Block label="Lane">{LANE[u.tier].label}</Block>
        <Block label="Needs first">{u.needs_feature}</Block>
        {u.includes.length > 0 && (
          <div className="sm:col-span-2">
            <div className="mb-1 text-[11.5px] font-[650] text-fg-2">Includes</div>
            <div className="flex flex-wrap gap-1.5">
              {u.includes.map((x) => (
                <Chip key={x} tone="outline">
                  {x}
                </Chip>
              ))}
            </div>
          </div>
        )}
        {u.industries.length > 0 && (
          <div className="sm:col-span-2">
            <div className="mb-1 text-[11.5px] font-[650] text-fg-2">Industries</div>
            <div className="flex flex-wrap gap-1.5">
              {u.industries.map((x) => (
                <Chip key={x}>{x}</Chip>
              ))}
            </div>
          </div>
        )}
        {u.accounts.length > 0 && (
          <div className="sm:col-span-2">
            <div className="mb-1 text-[11.5px] font-[650] text-fg-2">Target companies running it</div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px]">
              {u.accounts.map((a) => (
                <Link key={a.id} href={`/accounts/${a.id}`} className="font-[600] text-fg hover:underline">
                  {a.name}
                </Link>
              ))}
            </div>
          </div>
        )}
        {u.budget_source && (
          <p className="text-[12px] text-fg-3 sm:col-span-2">
            Budget source: {u.budget_source.startsWith("http") ? <Ext href={u.budget_source}>published source</Ext> : u.budget_source}
          </p>
        )}
      </div>
    </Card>
  );
}

function SignalsCard({ it }: { it: ProblemDetail }) {
  return (
    <Card>
      <CardHeader eyebrow="Live signals" title="What people are saying now" hint="Conversations found by the daily signals run in the last 30 days." />
      {it.signals.length === 0 ? (
        <EmptyState className="py-8" icon={<Radio className="size-4" />} title="No live signals yet">
          Signals show here when a tag for this {it.kind === "use_case" ? "use case" : "problem"} matches a new conversation.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {it.signals.map((s) => (
            <li key={s.id} className="flex min-w-0 items-center gap-2.5 px-5 py-2.5 text-[13px]">
              <PlatformDot platform={s.platform} />
              <Link href={`/signals?id=${s.id}`} className="min-w-0 flex-1 truncate text-fg hover:underline" title={s.title}>
                {s.title}
              </Link>
              {s.matched_phrase && <span className="hidden shrink-0 text-[11.5px] text-fg-3 sm:inline">“{s.matched_phrase}”</span>}
              <span className="shrink-0 text-[12px] text-fg-3">{timeAgo(s.found_at)}</span>
              <Ext href={s.url} className="shrink-0 text-[12px]">
                open
              </Ext>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function ThreadsCard({ it, noun }: { it: ProblemDetail; noun: string }) {
  return (
    <Card>
      <CardHeader eyebrow="Problem threads" title="Public threads to answer" hint={`Open issues and questions on this ${noun}. Comment drafts wait for the blog to go live.`} />
      {it.threads.length === 0 ? (
        <p className="border-t border-line px-5 py-4 text-[13px] text-fg-3">
          {it.topic_id ? "No threads yet. They are added from the map's examples and from live signals each day." : `Give this ${noun} a page to collect its threads.`}
        </p>
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {it.threads.map((t) => (
            <li key={t.id} className="px-5 py-2.5">
              <div className="flex min-w-0 items-center gap-2.5 text-[13px]">
                <PlatformDot platform={t.platform} />
                <Ext href={t.url} className="min-w-0 flex-1 truncate text-fg">
                  {t.title}
                </Ext>
                <Chip tone={THREAD[t.status].tone}>{THREAD[t.status].label}</Chip>
              </div>
              <div className="mt-0.5 pl-5 text-[12px] text-fg-3">
                {[t.place, t.account_name ? `at ${t.account_name}` : null, t.competitor_owned ? "competitor's repo: help only" : null, t.last_activity_on ? `active ${fmtDate(t.last_activity_on)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
