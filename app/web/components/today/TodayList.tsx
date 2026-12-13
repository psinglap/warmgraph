"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Building2, ChevronDown, ExternalLink, Inbox, Mail, PenLine, Send } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Chip, NewMarker, RelevanceChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { copyAndOpen, toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { channelLabel, platformLabel, postStatusLabel, stageLabel } from "@/lib/platforms";
import type { Today } from "@/lib/types";

type Item =
  | { kind: "signal"; key: string; rank: number; s: Today["signals"][number] }
  | { kind: "review"; key: string; rank: number; p: Today["posts_review"][number] }
  | { kind: "failed"; key: string; rank: number; p: Today["failed_posts"][number] }
  | { kind: "account"; key: string; rank: number; a: Today["accounts"][number] }
  | { kind: "outreach"; key: string; rank: number; m: Today["outreach"][number] };

function rankItems(t: Today): Item[] {
  const items: Item[] = [];
  t.failed_posts.forEach((p, i) => items.push({ kind: "failed", key: `f-${p.id}`, rank: 0 + i * 0.01, p }));
  t.signals.forEach((s, i) => {
    const base = s.relevance === "high" ? 1 : s.relevance === "medium" ? 4 : 6;
    items.push({ kind: "signal", key: `s-${s.id}`, rank: base + i * 0.01, s });
  });
  t.outreach.forEach((m, i) => items.push({ kind: "outreach", key: `o-${m.id}`, rank: 2 + i * 0.01, m }));
  t.posts_review.forEach((p, i) => items.push({ kind: "review", key: `r-${p.id}`, rank: 3 + i * 0.01, p }));
  t.accounts.forEach((a, i) => items.push({ kind: "account", key: `a-${a.id}`, rank: 5 + i * 0.01, a }));
  return items.sort((x, y) => x.rank - y.rank);
}

export function TodayList({ data }: { data: Today }) {
  const router = useRouter();
  const toast = useToast();
  const [done, setDone] = useState<Set<string>>(new Set());
  const [focus, setFocus] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, NoticeError | null>>({});
  const listRef = useRef<HTMLOListElement>(null);

  const items = useMemo(() => rankItems(data).filter((it) => !done.has(it.key)), [data, done]);

  const finish = (key: string, msg?: string) => {
    setDone((d) => new Set(d).add(key));
    if (msg) toast(msg);
  };

  const run = useCallback(async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    setErrors((e) => ({ ...e, [key]: null }));
    try {
      await fn();
      after?.();
    } catch (err) {
      setErrors((e) => ({ ...e, [key]: toNotice(err) }));
    } finally {
      setBusy(null);
    }
  }, []);

  const setSignal = useCallback(
    (key: string, id: string, status: "engaged" | "skipped") =>
      run(key, () => wg(`signals/${id}`, { method: "PATCH", body: { status } }), () => finish(key, status === "engaged" ? "Marked engaged" : "Skipped")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [run],
  );

  const copyOpenSignal = (it: Extract<Item, { kind: "signal" }>, body: string) => {
    copyAndOpen(body, it.s.link);
    toast(body ? "Draft copied. Paste it in the reply." : "Opened the conversation", {
      label: "Mark engaged",
      onClick: () => setSignal(it.key, it.s.id, "engaged"),
    });
  };

  // Keyboard: j/k move, e engaged, s skip, enter open
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, textarea, select, [contenteditable=true]") || e.metaKey || e.ctrlKey || e.altKey) return;
      if (!items.length) return;
      const cur = items[Math.min(focus, items.length - 1)];
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        setFocus((f) => Math.min(f + 1, items.length - 1));
      } else if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        setFocus((f) => Math.max(f - 1, 0));
      } else if (e.key === "e" && cur.kind === "signal") {
        setSignal(cur.key, cur.s.id, "engaged");
      } else if (e.key === "s" && cur.kind === "signal") {
        setSignal(cur.key, cur.s.id, "skipped");
      } else if (e.key === "Enter") {
        if (cur.kind === "signal") setOpen((o) => (o === cur.key ? null : cur.key));
        else if (cur.kind === "account") router.push(`/accounts/${cur.a.id}`);
        else if (cur.kind === "outreach") router.push(`/accounts/${cur.m.account_id}`);
        else router.push(`/content?post=${cur.p.id}`);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [items, focus, router, setSignal]);

  useEffect(() => {
    if (focus > items.length - 1) setFocus(Math.max(0, items.length - 1));
  }, [items.length, focus]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${focus}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [focus]);

  return (
    <section className="mt-8" aria-labelledby="todo-heading">
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h2 id="todo-heading" className="text-[15px] font-[650]">
            Your actions
          </h2>
          <p className="text-[12.5px] text-fg-3">Ranked by what matters most. One click each.</p>
        </div>
        <p className="hidden text-[11.5px] text-fg-3 md:block" aria-label="Keyboard shortcuts">
          <Kbd>j</Kbd>/<Kbd>k</Kbd> move · <Kbd>e</Kbd> engaged · <Kbd>s</Kbd> skip · <Kbd>↵</Kbd> open
        </p>
      </div>

      {items.length === 0 ? (
        <div className="card">
          <EmptyState icon={<Inbox className="size-5" />} title="You're all caught up">
            New conversations land here after the next scan. Check Signals for everything else.
          </EmptyState>
        </div>
      ) : (
        <ol ref={listRef} className="space-y-2">
          {items.map((it, idx) => (
            <li
              key={it.key}
              data-idx={idx}
              onMouseDown={() => setFocus(idx)}
              className={cn("card transition-shadow", idx === focus && "ring-2 ring-[color-mix(in_srgb,var(--accent)_70%,transparent)]")}
            >
              {it.kind === "signal" && (
                <SignalRow
                  it={it}
                  open={open === it.key}
                  busy={busy === it.key}
                  error={errors[it.key] ?? null}
                  onToggle={() => setOpen((o) => (o === it.key ? null : it.key))}
                  onCopyOpen={(body) => copyOpenSignal(it, body)}
                  onSkip={() => setSignal(it.key, it.s.id, "skipped")}
                  onEngaged={() => setSignal(it.key, it.s.id, "engaged")}
                />
              )}
              {it.kind === "review" && (
                <Row
                  icon={<PlatformDot platform={it.p.platform} />}
                  eyebrow={`Post to review · ${platformLabel(it.p.platform)} · ${postStatusLabel(it.p.status)}`}
                  title={<Link href={`/content?post=${it.p.id}`} className="hover:underline">{it.p.title}</Link>}
                  meta={!it.p.is_clear ? <Chip tone="warn">{it.p.gate}</Chip> : null}
                  error={errors[it.key] ?? null}
                  actions={
                    <>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy === it.key}
                        onClick={() => run(it.key, () => wg(`posts/${it.p.id}/review`, { body: { decision: "request_changes" } }), () => finish(it.key, "Changes requested"))}
                      >
                        Request changes
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busy === it.key}
                        onClick={() => run(it.key, () => wg(`posts/${it.p.id}/review`, { body: { decision: "approve" } }), () => finish(it.key, "Approved, ready to schedule"))}
                      >
                        Approve
                      </Button>
                    </>
                  }
                />
              )}
              {it.kind === "failed" && (
                <Row
                  icon={<AlertTriangle className="size-4 text-crit" aria-hidden />}
                  eyebrow={`Post failed · ${platformLabel(it.p.platform)}`}
                  title={it.p.title}
                  meta={it.p.notes ? <span className="text-[12.5px] text-fg-2">{it.p.notes}</span> : null}
                  actions={
                    <ButtonLink size="sm" variant="primary" href={`/content?post=${it.p.id}`}>
                      Fix post
                    </ButtonLink>
                  }
                />
              )}
              {it.kind === "account" && (
                <Row
                  icon={<Building2 className="size-4 text-fg-3" aria-hidden />}
                  eyebrow={`Account to reach · ${stageLabel(it.a.stage)}`}
                  title={it.a.name}
                  meta={
                    <span className="text-[12.5px] text-fg-2">
                      {it.a.next_step ? `Next: ${it.a.next_step}` : it.a.latest_signal ? `Latest: ${it.a.latest_signal}` : it.a.domain}
                    </span>
                  }
                  actions={
                    <ButtonLink size="sm" variant="primary" href={`/accounts/${it.a.id}`}>
                      Reach out
                    </ButtonLink>
                  }
                />
              )}
              {it.kind === "outreach" && (
                <OutreachRow
                  m={it.m}
                  busy={busy === it.key}
                  error={errors[it.key] ?? null}
                  onSend={() => run(it.key, () => wg(`messages/${it.m.id}/send`, { body: { draft_only: false } }), () => finish(it.key, "Email sent"))}
                  onMarkSent={() =>
                    run(
                      it.key,
                      async () => {
                        if (it.m.channel !== "email") await navigator.clipboard.writeText(it.m.body).catch(() => {});
                        await wg(`messages/${it.m.id}/mark-sent`, { method: "POST" });
                      },
                      () => finish(it.key, "Marked sent"),
                    )
                  }
                />
              )}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="rounded border border-line-strong bg-surface px-1 font-sans text-[10.5px] text-fg-2">{children}</kbd>;
}

function Row({ icon, eyebrow, title, meta, actions, error }: { icon: React.ReactNode; eyebrow: string; title: React.ReactNode; meta?: React.ReactNode; actions: React.ReactNode; error?: NoticeError | null }) {
  return (
    <div className="px-4 py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-1 flex w-4 shrink-0 justify-center">{icon}</span>
          <div className="min-w-0">
            <div className="eyebrow mb-0.5">{eyebrow}</div>
            <div className="truncate text-[14px] font-[600] text-fg">{title}</div>
            {meta && <div className="mt-1">{meta}</div>}
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-1.5">{actions}</div>
      </div>
      {error && <ApiNotice error={error} className="mt-3" />}
    </div>
  );
}

function SignalRow({
  it,
  open,
  busy,
  error,
  onToggle,
  onCopyOpen,
  onSkip,
  onEngaged,
}: {
  it: Extract<Item, { kind: "signal" }>;
  open: boolean;
  busy: boolean;
  error: NoticeError | null;
  onToggle: () => void;
  onCopyOpen: (body: string) => void;
  onSkip: () => void;
  onEngaged: () => void;
}) {
  const s = it.s;
  const [body, setBody] = useState(s.draft ?? "");
  const [saved, setSaved] = useState<"idle" | "saving" | "saved">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const onChange = (v: string) => {
    setBody(v);
    setSaved("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        await wg(`signals/${s.id}/draft`, { method: "PUT", body: { body: v } });
        setSaved("saved");
      } catch {
        setSaved("idle");
      }
    }, 800);
  };

  return (
    <div className="px-4 py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-1.5 flex w-4 shrink-0 justify-center">
            <PlatformDot platform={s.platform} />
          </span>
          <div className="min-w-0">
            <div className="mb-0.5 flex items-center gap-2">
              <span className="eyebrow">Reply · {platformLabel(s.platform)}</span>
              {s.status === "new" && <NewMarker />}
              <span className="text-[11.5px] text-fg-3">{timeAgo(s.found_at)}</span>
            </div>
            <a href={s.link ?? undefined} target="_blank" rel="noreferrer" className="line-clamp-2 text-[14px] font-[600] text-fg hover:underline">
              {s.title}
            </a>
            {s.why && <p className="mt-1 line-clamp-2 text-[12.5px] text-fg-2">{s.why}</p>}
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <RelevanceChip value={s.relevance} />
              {s.engagement_text && <span className="text-[11.5px] text-fg-3">{s.engagement_text}</span>}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={onToggle} aria-expanded={open} icon={<ChevronDown className={cn("size-3.5 transition-transform", open && "rotate-180")} />}>
            {s.draft ? "Draft" : "Write"}
          </Button>
          <Button size="sm" variant="ghost" onClick={onSkip} disabled={busy}>
            Skip
          </Button>
          <Button size="sm" variant="primary" onClick={() => onCopyOpen(body)} icon={<ExternalLink className="size-3.5" />}>
            {body ? "Copy & open" : "Open"}
          </Button>
        </div>
      </div>
      {open && (
        <div className="mt-3 border-t border-line pt-3 sm:ml-7">
          <label htmlFor={`draft-${s.id}`} className="eyebrow mb-1.5 flex items-center justify-between">
            <span>Your reply</span>
            <span className="normal-case tracking-normal" aria-live="polite">
              {saved === "saving" ? "Saving…" : saved === "saved" ? "Saved" : ""}
            </span>
          </label>
          <Textarea id={`draft-${s.id}`} rows={5} value={body} onChange={(e) => onChange(e.target.value)} placeholder="Write a helpful reply…" />
          <div className="mt-2 flex justify-end">
            <Button size="sm" variant="secondary" onClick={onEngaged} loading={busy}>
              Mark engaged
            </Button>
          </div>
        </div>
      )}
      {error && <ApiNotice error={error} className="mt-3" />}
    </div>
  );
}

function OutreachRow({ m, busy, error, onSend, onMarkSent }: { m: Today["outreach"][number]; busy: boolean; error: NoticeError | null; onSend: () => void; onMarkSent: () => void }) {
  const email = m.channel === "email";
  return (
    <Row
      icon={email ? <Mail className="size-4 text-fg-3" aria-hidden /> : <PenLine className="size-4 text-fg-3" aria-hidden />}
      eyebrow={`Outreach draft · ${channelLabel(m.channel)}`}
      title={
        <Link href={`/accounts/${m.account_id}`} className="hover:underline">
          {m.account_name}
          {m.subject ? ` — ${m.subject}` : ""}
        </Link>
      }
      meta={<p className="line-clamp-2 text-[12.5px] text-fg-2">{m.recommended_reason || m.body}</p>}
      error={error}
      actions={
        email ? (
          <>
            <Button size="sm" variant="ghost" onClick={onMarkSent} disabled={busy}>
              Mark sent
            </Button>
            <Button size="sm" variant="primary" onClick={onSend} loading={busy} icon={<Send className="size-3.5" />}>
              Send
            </Button>
          </>
        ) : (
          <Button size="sm" variant="primary" onClick={onMarkSent} loading={busy}>
            Copy & mark sent
          </Button>
        )
      }
    />
  );
}
