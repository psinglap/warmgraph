"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight, BookOpen, Building2, GitBranch, Search, Target, Users } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Form";
import { cn } from "@/lib/cn";
import { fmtNum } from "@/lib/format";
import type { Fit, ProblemItem } from "@/lib/types-market";
import { FIT, FitChip } from "./meta";

const SOURCE: Record<string, { label: string; color: string }> = {
  github: { label: "GitHub", color: "var(--fg)" },
  stack_overflow: { label: "Stack Overflow", color: "#f48024" },
  reddit: { label: "Reddit", color: "#ff4500" },
  hacker_news: { label: "Hacker News", color: "#ff6600" },
};
const sourceOf = (k: string) => SOURCE[k] ?? { label: k.replace(/_/g, " "), color: "var(--fg-3)" };

/** One list: each problem is a pattern across live signals. The numbers behind it, then what to write for it. */
export function ProblemsList({ items }: { items: ProblemItem[] }) {
  const [fit, setFit] = useState<Fit | "all">("all");
  const [q, setQ] = useState("");
  const count = (f: Fit) => items.filter((i) => i.fit === f).length;
  const shown = items.filter(
    (i) => (fit === "all" || i.fit === fit) && (!q || `${i.name} ${i.summary ?? ""} ${i.our_answer ?? ""}`.toLowerCase().includes(q.toLowerCase())),
  );
  const max = Math.max(1, ...items.map((i) => i.items));

  if (!items.length) {
    return (
      <Card>
        <EmptyState icon={<Target className="size-4" />} title="No problems yet">
          Start a{" "}
          <Link href="/run" className="font-[600] text-fg underline decoration-line-strong underline-offset-2">
            Live run
          </Link>
          . After Live signals, the Problems agent finds the issues people raise again and again, with the numbers behind each.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip active={fit === "all"} onClick={() => setFit("all")} count={items.length}>
          All
        </FilterChip>
        {(Object.keys(FIT) as Fit[]).map((f) =>
          count(f) ? (
            <FilterChip key={f} active={fit === f} onClick={() => setFit(f)} count={count(f)}>
              {FIT[f].label}
            </FilterChip>
          ) : null,
        )}
        <div className="relative w-full sm:ml-auto sm:w-56" role="search">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" aria-hidden />
          <Input aria-label="Search problems" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="pl-8" />
        </div>
      </div>

      {shown.length === 0 ? (
        <Card>
          <EmptyState icon={<Target className="size-4" />} title="Nothing matches">
            Clear the filter or search to see more.
          </EmptyState>
        </Card>
      ) : (
        <ol className="space-y-3">
          {shown.map((i) => (
            <li key={i.id}>
              <ProblemRow item={i} max={max} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function ProblemRow({ item: i, max }: { item: ProblemItem; max: number }) {
  const sources = Object.entries(i.items_by_source ?? {}).sort((a, b) => b[1] - a[1]);
  const writes = i.fit !== "not_fit" && (i.blog_title || i.repo_name);
  return (
    <Card className="grid gap-x-6 gap-y-4 p-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* the pattern */}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/problems/${i.id}`} className="text-[15px] font-[650] text-fg hover:underline">
            {i.name}
          </Link>
          <FitChip item={i} />
        </div>
        {(i.summary || i.our_answer) && <p className="mt-1.5 text-[13px] leading-snug text-fg-2">{i.summary || i.our_answer}</p>}
        {i.summary && i.our_answer && (
          <p className="mt-1.5 text-[12.5px] leading-snug text-fg-3">
            <span className="font-[600] text-fg-2">Our answer: </span>
            {i.our_answer}
          </p>
        )}
      </div>

      {/* the numbers behind it */}
      <div className="min-w-0">
        <div className="eyebrow mb-1.5">Behind it</div>
        {i.items > 0 ? (
          <>
            <div className="flex items-baseline gap-1.5">
              <span className="num text-[22px] font-[700] leading-none text-fg">{fmtNum(i.items)}</span>
              <span className="text-[12px] text-fg-2">{i.items === 1 ? "issue" : "issues"} in this pattern</span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3" aria-hidden>
              <div className="flex h-full" style={{ width: `${Math.max(4, (i.items / max) * 100)}%` }}>
                {sources.map(([k, n]) => (
                  <span key={k} className="h-full" style={{ width: `${(n / Math.max(1, i.items)) * 100}%`, background: sourceOf(k).color }} />
                ))}
              </div>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11.5px] text-fg-2">
              {sources.map(([k, n]) => (
                <span key={k}>
                  {sourceOf(k).label} <span className="num font-[600] text-fg">{n}</span>
                </span>
              ))}
              {i.has_counts && (
                <span className="text-fg-3" title="All GitHub issues and Stack Overflow questions matching this problem, last 4 years">
                  · {fmtNum(i.gh)} GH · {fmtNum(i.so)} SO in 4 yrs
                </span>
              )}
            </div>
          </>
        ) : i.has_counts ? (
          <>
            <div className="flex items-baseline gap-1.5">
              <span className="num text-[22px] font-[700] leading-none text-fg">{fmtNum(i.gh + i.so)}</span>
              <span className="text-[12px] text-fg-2">public issues and questions, 4 yrs</span>
            </div>
            <div className="mt-1.5 text-[11.5px] text-fg-2">
              GitHub <span className="num font-[600] text-fg">{fmtNum(i.gh)}</span> · Stack Overflow <span className="num font-[600] text-fg">{fmtNum(i.so)}</span>
            </div>
          </>
        ) : (
          <p className="text-[12.5px] text-fg-3">Counted on the next Live run.</p>
        )}
        {(i.people > 0 || i.companies > 0) && (
          <div className="mt-2 flex gap-3 text-[11.5px] text-fg-2">
            {i.people > 0 && (
              <span className="inline-flex items-center gap-1">
                <Users className="size-3 text-fg-3" aria-hidden />
                <span className="num font-[600] text-fg">{i.people}</span> people
              </span>
            )}
            {i.companies > 0 && (
              <span className="inline-flex items-center gap-1">
                <Building2 className="size-3 text-fg-3" aria-hidden />
                <span className="num font-[600] text-fg">{i.companies}</span> companies
              </span>
            )}
          </div>
        )}
      </div>

      {/* what to write */}
      <div className="min-w-0">
        <div className="eyebrow mb-1.5">Write for it</div>
        {writes ? (
          <ul className="space-y-2">
            {i.blog_title && <Idea icon={<BookOpen className="size-3.5" />} kind="Blog" title={i.blog_title} sub={i.blog_angle} url={i.blog_url} live={i.blog_live} />}
            {i.repo_name && <Idea icon={<GitBranch className="size-3.5" />} kind="GitHub" title={i.repo_name} sub={i.repo_idea} url={i.code_url} live={i.code_live} mono />}
          </ul>
        ) : (
          <p className="text-[12.5px] text-fg-3">{i.fit === "not_fit" ? "Not a fit: help in threads, don't pitch." : "No suggestion yet."}</p>
        )}
        <Link href={`/problems/${i.id}`} className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-[600] text-fg-2 hover:text-fg">
          Open <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
    </Card>
  );
}

function Idea({ icon, kind, title, sub, url, live, mono }: { icon: React.ReactNode; kind: string; title: string; sub: string | null; url: string | null; live: boolean; mono?: boolean }) {
  const state = live ? "Live" : url ? "Linked" : "Suggested";
  return (
    <li className="flex gap-2">
      <span className="mt-0.5 shrink-0 text-fg-3" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-[600] text-fg-3">{kind}</span>
          <span className={cn("inline-flex items-center gap-1 text-[10.5px]", live ? "text-ok" : url ? "text-warn" : "text-fg-3")}>
            <span className={cn("size-1.5 rounded-full", live ? "bg-ok" : url ? "bg-warn" : "bg-surface-3")} aria-hidden />
            {state}
          </span>
        </div>
        <div className={cn("text-[13px] font-[600] leading-snug text-fg", mono && "font-mono text-[12.5px]")}>{title}</div>
        {sub && <p className="line-clamp-2 text-[12px] leading-snug text-fg-2">{sub}</p>}
      </div>
    </li>
  );
}
