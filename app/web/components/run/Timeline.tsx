"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { ArrowRight, ArrowUpRight, Check, ChevronDown, CircleMinus, CircleX } from "lucide-react";
import { Chip, type Tone } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import { PAGE_HREF, PAGE_LABEL, type AgentStatus, type RunAgent } from "@/lib/types-run";
import { countEntries, fmtElapsed, STATUS_LABEL } from "./runFormat";

const TONE: Record<AgentStatus, Tone> = { waiting: "neutral", running: "lift", done: "ok", failed: "crit", skipped: "outline" };

export function StatusIcon({ status }: { status: AgentStatus }) {
  if (status === "running") {
    return (
      <span className="relative flex size-4 items-center justify-center" aria-hidden>
        <span className="absolute inline-flex size-2.5 animate-ping rounded-full bg-lift opacity-40" />
        <span className="relative inline-flex size-2 rounded-full bg-lift" />
      </span>
    );
  }
  if (status === "done") return <Check className="size-4 text-ok" aria-hidden />;
  if (status === "failed") return <CircleX className="size-4 text-crit" aria-hidden />;
  if (status === "skipped") return <CircleMinus className="size-4 text-fg-3" aria-hidden />;
  return <span className="block size-2 rounded-full border-[1.5px] border-line-strong" aria-hidden />;
}

/** The agents, top to bottom in the order they run. The running one is open and streams what it creates;
 *  a finished one folds to a one-line result with a link to the page it filled. */
export function Timeline({ agents }: { agents: RunAgent[] }) {
  return (
    <ol className="relative mt-6" aria-label="Agents, in run order">
      {agents.map((a, i) => {
        const group = i === 0 ? "Market" : a.key === "signals" ? "From live signals" : null;
        return (
          <Fragment key={a.key}>
            {group && (
              <li className={cn("eyebrow mb-2", i > 0 && "mt-3")} aria-hidden>
                {group}
              </li>
            )}
            <Step agent={a} n={i + 1} last={i === agents.length - 1} />
          </Fragment>
        );
      })}
    </ol>
  );
}

function Step({ agent, n, last }: { agent: RunAgent; n: number; last: boolean }) {
  const [open, setOpen] = useState(false);
  const { status } = agent;
  const running = status === "running";
  const finished = status === "done" || status === "failed" || status === "skipped";
  const expanded = running || (finished && open);
  const counts = countEntries(agent.counts);
  const href = PAGE_HREF[agent.page];
  const lineDone = status === "done" || status === "failed" || status === "skipped";

  return (
    <li className="relative pl-9">
      {/* rail + node */}
      {!last && <span className={cn("absolute left-[11px] top-[22px] bottom-0 w-px", lineDone ? "bg-ok/40" : "bg-line")} aria-hidden />}
      <span
        className={cn(
          "absolute left-0 top-[9px] flex size-[23px] items-center justify-center rounded-full border bg-bg",
          running ? "border-[color-mix(in_srgb,var(--brand-lift)_45%,transparent)]" : status === "done" ? "border-ok/40" : "border-line",
        )}
      >
        <StatusIcon status={status} />
      </span>

      <div
        className={cn(
          "mb-3 rounded-[14px] transition-colors",
          running ? "card ring-1 ring-[color-mix(in_srgb,var(--brand-lift)_35%,transparent)]" : finished ? "card" : "border border-dashed border-line",
        )}
        aria-label={`${agent.label}: ${STATUS_LABEL[status]}`}
      >
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-4 py-2.5">
          <span className="num text-[11px] font-[600] text-fg-3">{String(n).padStart(2, "0")}</span>
          <h3 className={cn("text-[14px] font-[650]", status === "waiting" || status === "skipped" ? "text-fg-2" : "text-fg")}>{agent.label}</h3>
          {status === "waiting" && <span className="hidden truncate text-[12px] text-fg-3 sm:inline">{agent.does}</span>}
          {finished && counts.length > 0 && (
            <span className="text-[12px] text-fg-2">
              {counts.map((c, i) => (
                <span key={c.key}>
                  {i > 0 && " · "}
                  <span className="num font-[650] text-fg">{c.value}</span> {c.label}
                </span>
              ))}
            </span>
          )}
          <span className="ml-auto flex items-center gap-2">
            {agent.elapsed_s != null && <span className="num text-[11px] text-fg-3">{fmtElapsed(agent.elapsed_s)}</span>}
            {status !== "done" && <Chip tone={TONE[status]}>{STATUS_LABEL[status]}</Chip>}
            {status === "done" && href && (
              <Link href={href} className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[12px] font-[600] text-fg-2 hover:border-line-strong hover:text-fg">
                {PAGE_LABEL[agent.page]} <ArrowRight className="size-3" aria-hidden />
              </Link>
            )}
            {finished && agent.items.length > 0 && (
              <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-label={open ? `Hide what ${agent.label} created` : `Show what ${agent.label} created`}
                className="rounded-[7px] p-1 text-fg-3 hover:bg-surface-2 hover:text-fg"
              >
                <ChevronDown className={cn("size-4 transition-transform", open && "rotate-180")} aria-hidden />
              </button>
            )}
          </span>
        </div>

        {running && <p className="-mt-1 px-4 pb-2 text-[12.5px] text-fg-2">{agent.does}</p>}
        {running && counts.length > 0 && (
          <div className="flex flex-wrap gap-x-3 px-4 pb-2 text-[12px] text-fg-2">
            {counts.map((c) => (
              <span key={c.key}>
                <span className="num font-[650] text-fg">{c.value}</span> {c.label}
              </span>
            ))}
          </div>
        )}
        {(agent.note || agent.error) && (finished || running) && (
          <div className="-mt-1 px-4 pb-2.5">
            {agent.note && <p className="text-[12px] text-fg-2">{agent.note}</p>}
            {agent.error && (
              <p className="line-clamp-2 text-[12px] text-crit" title={agent.error}>
                {agent.error}
              </p>
            )}
          </div>
        )}

        {expanded && agent.items.length > 0 && (
          <ul className="border-t border-line px-1.5 py-1.5" aria-label={`Newest from ${agent.label}`}>
            {agent.items.map((it) => (
              <li key={it.id} className="animate-[wg-fade-in_.5s_ease-out]">
                <Link href={it.href} className="group flex items-baseline gap-2 rounded-[8px] px-2.5 py-1.5 text-[12.5px] hover:bg-surface-2">
                  <span className="shrink-0 font-[600] text-fg-3">{it.kind}</span>
                  <span className="min-w-0 flex-1 truncate text-fg">
                    {it.title}
                    {it.meta && <span className="text-fg-3"> · {it.meta}</span>}
                  </span>
                  <ArrowUpRight className="size-3.5 shrink-0 self-center text-fg-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
        {running && agent.items.length === 0 && <p className="px-4 pb-3 text-[12px] text-fg-3">Working… items appear here as they are found.</p>}
      </div>
    </li>
  );
}
