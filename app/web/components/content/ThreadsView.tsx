"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Check, Copy, ExternalLink, MessagesSquare, SkipForward, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip, FilterChip, type Tone } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { EmptyState } from "@/components/ui/EmptyState";
import { useToast } from "@/components/ui/Toast";
import { copyAndOpen, toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import { platformColor, platformLabel } from "@/lib/platforms";
import type { Thread, ThreadStatus, Topic } from "@/lib/types-content";
import { THREAD_STATUSES, threadStatusLabel } from "./util";

const TONE: Partial<Record<ThreadStatus, Tone>> = { to_review: "lift", changes_needed: "warn", approved: "ok", posted: "ok", skipped: "outline" };
const SOURCE: Record<string, string> = { backfill: "Found by search", live_signal: "From live signals", weekly_search: "Weekly search" };

export function ThreadsView({ threads: initial, topics, openThreadId }: { threads: Thread[]; topics: Topic[]; openThreadId: string | null }) {
  const router = useRouter();
  const [threads, setThreads] = useState(initial);
  const [status, setStatus] = useState<string>(() => (initial.some((t) => t.status === "to_review") ? "to_review" : ""));
  const [platform, setPlatform] = useState("");
  const [topic, setTopic] = useState("");
  const [open, setOpen] = useState<Thread | null>(() => initial.find((t) => t.id === openThreadId) ?? null);

  const platforms = useMemo(() => Array.from(new Set(threads.map((t) => t.platform))), [threads]);
  const shown = threads.filter((t) => (!status || t.status === status) && (!platform || t.platform === platform) && (!topic || t.topics.some((x) => x.id === topic)));
  const update = (t: Thread) => {
    setThreads((xs) => xs.map((x) => (x.id === t.id ? t : x)));
    setOpen(t);
  };

  if (threads.length === 0) {
    return (
      <EmptyState icon={<MessagesSquare className="size-4" />} title="No threads yet">
        Open a problem or use case and choose “Find threads”. Threads from live signals on those problems are added every morning.
      </EmptyState>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        <FilterChip active={!status} onClick={() => setStatus("")} count={threads.length}>All</FilterChip>
        {THREAD_STATUSES.map((s) => {
          const n = threads.filter((t) => t.status === s.key).length;
          return n ? (
            <FilterChip key={s.key} active={status === s.key} onClick={() => setStatus(status === s.key ? "" : s.key)} count={n}>
              {s.label}
            </FilterChip>
          ) : null;
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {platforms.length > 1 &&
          platforms.map((p) => (
            <FilterChip key={p} active={platform === p} onClick={() => setPlatform(platform === p ? "" : p)} dot={platformColor(p)}>
              {platformLabel(p)}
            </FilterChip>
          ))}
        {topics.length > 0 && (
          <Select aria-label="Problem or use case" value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full sm:w-[260px]">
            <option value="">Every problem and use case</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>{t.title}</option>
            ))}
          </Select>
        )}
      </div>

      <Card className="divide-y divide-line">
        {shown.length === 0 && <p className="px-4 py-8 text-center text-[13px] text-fg-3">No threads match these filters.</p>}
        {shown.map((t) => (
          <button key={t.id} type="button" onClick={() => setOpen(t)} className="flex w-full flex-col gap-1 px-4 py-3 text-left hover:bg-surface-2 sm:flex-row sm:items-center sm:gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <PlatformDot platform={t.platform} />
              <span className="truncate text-[13.5px] font-[600] text-fg">{t.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-fg-3 sm:shrink-0">
              {t.place && <span className="max-w-[160px] truncate">{t.place}</span>}
              {t.last_activity_on && <span>active {fmtDate(t.last_activity_on)}</span>}
              {t.topics[0] && <span className="max-w-[180px] truncate">{t.topics[0].title}{t.topics.length > 1 ? ` +${t.topics.length - 1}` : ""}</span>}
              {t.competitor_owned && <Chip tone="warn">Competitor’s repo</Chip>}
              <Chip tone={TONE[t.status] ?? "neutral"}>{threadStatusLabel(t.status)}</Chip>
            </div>
          </button>
        ))}
      </Card>

      {open && (
        <ThreadDrawer
          key={open.id}
          thread={open}
          onSaved={update}
          onClose={() => {
            setOpen(null);
            router.refresh();
          }}
        />
      )}
    </div>
  );
}

function highlight(text: string) {
  return text.split(/(\{BLOG\}|\{CODE\}|\{DOC\})/g).map((part, i) =>
    /^\{(BLOG|CODE|DOC)\}$/.test(part) ? (
      <mark key={i} className="rounded bg-[color-mix(in_srgb,var(--warn)_18%,transparent)] px-1 text-warn">
        {part}
      </mark>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}

function ThreadDrawer({ thread, onSaved, onClose }: { thread: Thread; onSaved: (t: Thread) => void; onClose: () => void }) {
  const toast = useToast();
  const [t, setT] = useState(thread);
  const [draft, setDraft] = useState(thread.draft_comment ?? "");
  const [commentUrl, setCommentUrl] = useState(thread.comment_url ?? "");
  const [posting, setPosting] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const dirty = draft !== (t.draft_comment ?? "");
  const topic = t.topics[0];
  const preview = draft
    .replaceAll("{BLOG}", topic?.blog_live && topic.blog_url ? topic.blog_url : "{BLOG}")
    .replaceAll("{CODE}", topic?.code_live && topic.code_url ? topic.code_url : "{CODE}")
    .replaceAll("{DOC}", topic?.doc_live && topic.doc_url ? topic.doc_url : "{DOC}");
  const waiting = ["{BLOG}", "{CODE}", "{DOC}"].filter((m) => preview.includes(m));

  const call = async (label: string, fn: () => Promise<Thread>, msg: string) => {
    setBusy(label);
    setError(null);
    try {
      const next = await fn();
      setT(next);
      setDraft(next.draft_comment ?? "");
      onSaved(next);
      toast(msg);
      return next;
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };
  const saveDraft = () => call("save", () => wg<Thread>(`hub/threads/${t.id}/draft`, { method: "PUT", body: { body: draft } }), "Draft saved");
  const patch = (label: string, body: Record<string, unknown>, msg: string) =>
    call(label, async () => {
      if (dirty) await wg<Thread>(`hub/threads/${t.id}/draft`, { method: "PUT", body: { body: draft } });
      return wg<Thread>(`hub/threads/${t.id}`, { method: "PATCH", body });
    }, msg);

  const done = t.status === "posted" || t.status === "skipped";

  return (
    <Drawer
      open
      onClose={onClose}
      width={640}
      eyebrow={`${platformLabel(t.platform)}${t.place ? ` · ${t.place}` : ""}`}
      title={t.title}
      footer={
        !done && (
          <>
            <Button variant="ghost" className="mr-auto" onClick={() => patch("skip", { status: "skipped" }, "Skipped")} loading={busy === "skip"} icon={<SkipForward className="size-3.5" />}>
              Skip
            </Button>
            {dirty && <Button onClick={saveDraft} loading={busy === "save"}>Save draft</Button>}
            {t.status === "approved" ? (
              <Button variant="primary" onClick={() => setPosting(true)}>I posted it</Button>
            ) : (
              <>
                {t.status !== "changes_needed" && t.draft_comment && (
                  <Button onClick={() => patch("changes", { status: "changes_needed" }, "Marked for changes")} loading={busy === "changes"}>Needs changes</Button>
                )}
                <Button variant="primary" onClick={() => patch("approve", { status: "approved" }, "Approved. Post it, then paste the link.")} loading={busy === "approve"} disabled={!draft.trim() || waiting.length > 0}>
                  Approve
                </Button>
              </>
            )}
          </>
        )
      }
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-fg-2">
          <Chip tone={TONE[t.status] ?? "neutral"}>{threadStatusLabel(t.status)}</Chip>
          <span>{SOURCE[t.source] ?? t.source}</span>
          {t.opened_on && <span>· opened {fmtDate(t.opened_on)}</span>}
          {t.last_activity_on && <span>· active {fmtDate(t.last_activity_on)}</span>}
          {t.account_name && <Chip tone="lift">{t.account_name}</Chip>}
          <a href={t.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-[600] text-fg hover:underline">
            Read the thread <ExternalLink className="size-3" aria-hidden />
          </a>
        </div>
        {t.topics.length > 0 && (
          <p className="text-[12.5px] text-fg-2">
            About: {t.topics.map((x) => x.title).join(" · ")}
            {t.why_it_fits ? ` — ${t.why_it_fits}` : ""}
          </p>
        )}
        {t.competitor_owned && <Notice tone="warn">This is a competitor’s own repo or site. Help only: no product line, no link.</Notice>}
        {t.status === "waiting_for_blog" && <Notice tone="info">Waiting for the blog. The draft can be ready now; it moves to review as soon as the blog is live.</Notice>}
        <ApiNotice error={error} />

        {posting && (
          <div className="space-y-2 rounded-[12px] border border-line bg-surface-2 p-3">
            <Field label="Link to your comment">{(id) => <Input id={id} type="url" autoFocus value={commentUrl} onChange={(e) => setCommentUrl(e.target.value)} placeholder="https://…" />}</Field>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setPosting(false)}>Cancel</Button>
              <Button size="sm" variant="primary" disabled={!commentUrl.trim()} loading={busy === "posted"} onClick={() => patch("posted", { status: "posted", comment_url: commentUrl.trim() }, "Marked as posted")}>
                Save
              </Button>
            </div>
          </div>
        )}

        <Field label="Draft comment" hint="Help first. Answer their situation in their numbers, or ask a real question. A link only in the last line, as {BLOG} or {CODE}; it fills in once that link is live.">
          {(id) => <Textarea id={id} rows={8} value={draft} onChange={(e) => setDraft(e.target.value)} disabled={done} placeholder={t.competitor_owned ? "Answer their question. No link." : "Does it start right after… ? We measured this case here, if it helps: {BLOG}"} />}
        </Field>
        {!done && (
          <Button size="sm" onClick={() => call("write", () => wg<Thread>(`hub/threads/${t.id}/write-draft`, { body: {} }), "Draft written. Read the thread before approving.")} loading={busy === "write"} icon={<Sparkles className="size-3.5" />}>
            {t.draft_comment ? "Rewrite with AI" : "Write with AI"}
          </Button>
        )}

        {draft.trim() && (
          <section>
            <div className="mb-1 flex items-center justify-between">
              <div className="eyebrow">What gets posted</div>
              {!waiting.length && (
                <button type="button" onClick={() => copyAndOpen(preview, t.url)} className="inline-flex items-center gap-1 text-[12px] font-[600] text-fg-2 hover:text-fg">
                  <Copy className="size-3" aria-hidden /> Copy and open thread
                </button>
              )}
            </div>
            <div className="whitespace-pre-wrap rounded-[10px] border border-line bg-surface-2 p-3 text-[13px] text-fg">{highlight(preview)}</div>
            {waiting.length > 0 && <p className="mt-1 text-[12px] text-warn">{waiting.join(", ")} waits for its link to go live. You can approve once it does.</p>}
          </section>
        )}
        {t.comment_url && (
          <a href={t.comment_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-[600] text-ok hover:underline">
            <Check className="size-3.5" aria-hidden /> Your comment <ExternalLink className="size-3" aria-hidden />
          </a>
        )}
      </div>
    </Drawer>
  );
}
