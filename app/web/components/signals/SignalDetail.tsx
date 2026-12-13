"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ExternalLink, HeartHandshake, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip, RelevanceChip } from "@/components/ui/Chip";
import { Textarea } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { copyAndOpen, toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDateTime, timeAgo } from "@/lib/format";
import { groupLabel } from "@/lib/platforms";
import type { Signal } from "@/lib/types";

const ACTION_LABELS: Record<string, string> = {
  reply: "Reply in the thread",
  quote: "Quote and add your take",
  like: "A like is enough",
  answer: "Answer the question",
  skip: "Probably skip",
};

export function SignalDetail({ signal, onChanged, onBack }: { signal: Signal; onChanged: (s: Signal, opts?: { moved?: boolean }) => void; onBack: () => void }) {
  const toast = useToast();
  const [body, setBody] = useState(signal.draft?.body ?? "");
  const [save, setSave] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [busy, setBusy] = useState<"regen" | "engaged" | "skipped" | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(signal);
  useEffect(() => {
    latest.current = signal;
  }, [signal]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const persist = async (v: string) => {
    setSave("saving");
    try {
      const r = await wg<{ id: string }>(`signals/${signal.id}/draft`, { method: "PUT", body: { body: v } });
      setSave("saved");
      const s = latest.current;
      onChanged({
        ...s,
        status: s.status === "new" ? "drafted" : s.status,
        draft: { ...(s.draft ?? { status: "draft", channel: "", created_via: "app" }), id: r.id, body: v },
      });
    } catch (e) {
      setSave("error");
      setError(toNotice(e));
    }
  };

  const onEdit = (v: string) => {
    setBody(v);
    setSave("saving");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => persist(v), 800);
  };

  const setStatus = async (status: "engaged" | "skipped") => {
    setBusy(status);
    setError(null);
    try {
      if (timer.current) {
        clearTimeout(timer.current);
        timer.current = null;
        if (body !== (signal.draft?.body ?? "")) await wg(`signals/${signal.id}/draft`, { method: "PUT", body: { body } });
      }
      await wg(`signals/${signal.id}`, { method: "PATCH", body: { status } });
      toast(status === "engaged" ? "Marked engaged" : "Skipped");
      onChanged({ ...signal, status }, { moved: true });
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const regenerate = async () => {
    setBusy("regen");
    setError(null);
    try {
      const r = await wg<{ id: string; body: string }>(`signals/${signal.id}/draft/regenerate`, { method: "POST" });
      setBody(r.body);
      setSave("saved");
      onChanged({ ...signal, status: signal.status === "new" ? "drafted" : signal.status, draft: { ...(signal.draft ?? { status: "draft", channel: "", created_via: "warmgraph_ai" }), id: r.id, body: r.body } });
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const copyOpen = () => {
    copyAndOpen(body, signal.link);
    toast(body ? "Draft copied. Paste it in the reply." : "Opened the conversation", { label: "Mark engaged", onClick: () => setStatus("engaged") });
  };

  const honest = signal.tags.some((t) => t.honest_only);
  const done = signal.status === "engaged" || signal.status === "skipped";

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-line px-5 py-4">
        <button type="button" onClick={onBack} className="mb-2 inline-flex items-center gap-1 text-[12.5px] text-fg-3 hover:text-fg lg:hidden">
          <ArrowLeft className="size-3.5" /> All conversations
        </button>
        <div className="mb-1.5 flex flex-wrap items-center gap-2 text-[12px] text-fg-3">
          <PlatformDot platform={signal.platform} withLabel />
          {signal.author_name && <span>· {signal.author_name}</span>}
          {signal.posted_at && <span title={fmtDateTime(signal.posted_at)}>· {timeAgo(signal.posted_at)}</span>}
          <RelevanceChip value={signal.relevance} />
        </div>
        <h2 className="text-[16px] font-[650] leading-snug text-fg">
          {signal.link ? (
            <a href={signal.link} target="_blank" rel="noreferrer" className="hover:underline">
              {signal.title}
            </a>
          ) : (
            signal.title
          )}
        </h2>
        <div className="mt-1 flex flex-wrap gap-x-3 text-[12px] text-fg-3">
          {signal.engagement_text && <span>{signal.engagement_text}</span>}
          {signal.account_name && <span>Account: {signal.account_name}</span>}
          {signal.expires_at && <span>Fresh for {timeAgo(signal.expires_at).replace(/^in /, "")}</span>}
        </div>
      </div>

      <div className="space-y-5 px-5 py-4">
        {signal.excerpt && <p className="whitespace-pre-line rounded-[10px] bg-surface-2 px-3.5 py-2.5 text-[13px] leading-relaxed text-fg-2">{signal.excerpt}</p>}

        {signal.tags.length > 0 && (
          <section aria-label="Why we found this">
            <div className="eyebrow mb-1.5">Why we found this</div>
            <div className="flex flex-wrap gap-1.5">
              {signal.tags.map((t) => (
                <Chip key={t.id} tone="outline" title={groupLabel(t.group)}>
                  {t.name}
                  {t.phrase ? ` · “${t.phrase}”` : ""}
                </Chip>
              ))}
            </div>
          </section>
        )}

        {honest && (
          <Notice tone="info">
            <span className="inline-flex items-center gap-1.5 font-[600] text-fg">
              <HeartHandshake className="size-3.5" aria-hidden /> Help, don&apos;t pitch.
            </span>{" "}
            This conversation matched a tag marked honest-only. Answer the question; leave the product out unless asked.
          </Notice>
        )}

        {(signal.why || signal.suggested_action) && (
          <section className="grid gap-4 sm:grid-cols-2">
            {signal.why && (
              <div>
                <div className="eyebrow mb-1">Why it matters</div>
                <p className="text-[13px] text-fg">{signal.why}</p>
              </div>
            )}
            {signal.suggested_action && (
              <div>
                <div className="eyebrow mb-1">Suggested</div>
                <p className="text-[13px] text-fg">{ACTION_LABELS[signal.suggested_action] ?? signal.suggested_action}</p>
              </div>
            )}
          </section>
        )}

        <section>
          <label htmlFor={`draft-${signal.id}`} className="mb-1.5 flex items-center justify-between">
            <span className="eyebrow">Your reply</span>
            <span className="text-[11.5px] text-fg-3" aria-live="polite">
              {save === "saving" ? "Saving…" : save === "saved" ? "Saved" : save === "error" ? "Not saved" : signal.draft?.created_via === "warmgraph_ai" ? "Written by Warmgraph AI" : ""}
            </span>
          </label>
          <Textarea id={`draft-${signal.id}`} rows={9} value={body} onChange={(e) => onEdit(e.target.value)} placeholder="Write a reply that helps. It saves as you type." />
        </section>

        <ApiNotice error={error} />

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" onClick={copyOpen} icon={<ExternalLink className="size-3.5" />}>
            {body ? "Copy & open" : "Open conversation"}
          </Button>
          <Button onClick={regenerate} loading={busy === "regen"} icon={busy !== "regen" && <RefreshCw className="size-3.5" />}>
            Regenerate
          </Button>
          <div className="ml-auto flex items-center gap-1.5">
            {!done && (
              <Button variant="ghost" onClick={() => setStatus("skipped")} loading={busy === "skipped"}>
                Skip
              </Button>
            )}
            {signal.status !== "engaged" && (
              <Button onClick={() => setStatus("engaged")} loading={busy === "engaged"}>
                Mark engaged
              </Button>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}
