"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Code2, FileText, MessagesSquare, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import type { Topic } from "@/lib/types-content";
import { FIT_LABEL, TOPIC_STAGES } from "./util";

export function TopicsBoard({ topics, onOpen }: { topics: Topic[]; onOpen: (id: string) => void }) {
  const router = useRouter();
  const toast = useToast();
  const [kind, setKind] = useState<"" | "problem" | "use_case">("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ kind: "problem", title: "" });

  const sync = async () => {
    setBusy("sync");
    setError(null);
    try {
      const r = await wg<{ created: number }>("hub/topics/sync", { body: {} });
      toast(r.created ? `Added ${r.created} from the market map` : "Everything from the market map is already here");
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy("add");
    setError(null);
    try {
      const t = await wg<Topic>("hub/topics", { body: { kind: form.kind, title: form.title.trim() } });
      setAdding(false);
      setForm({ ...form, title: "" });
      router.refresh();
      onOpen(t.id);
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const shown = kind ? topics.filter((t) => t.kind === kind) : topics;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <FilterChip active={!kind} onClick={() => setKind("")} count={topics.length}>All</FilterChip>
          <FilterChip active={kind === "problem"} onClick={() => setKind(kind === "problem" ? "" : "problem")} count={topics.filter((t) => t.kind === "problem").length}>
            Problems
          </FilterChip>
          <FilterChip active={kind === "use_case"} onClick={() => setKind(kind === "use_case" ? "" : "use_case")} count={topics.filter((t) => t.kind === "use_case").length}>
            Use cases
          </FilterChip>
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={sync} loading={busy === "sync"} icon={<RefreshCw className="size-3.5" />}>
            Bring in from market map
          </Button>
          <Button size="sm" onClick={() => setAdding(!adding)} icon={<Plus className="size-3.5" />}>
            Add
          </Button>
        </div>
      </div>
      {adding && (
        <form onSubmit={add} className="grid gap-2 rounded-[12px] border border-line bg-surface-2 p-3 sm:grid-cols-[160px_1fr_auto]">
          <Field label="Kind">
            {(id) => (
              <Select id={id} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                <option value="problem">Problem</option>
                <option value="use_case">Use case</option>
              </Select>
            )}
          </Field>
          <Field label="Name">{(id) => <Input id={id} autoFocus value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="What engineers run into" />}</Field>
          <div className="flex items-end">
            <Button type="submit" variant="primary" loading={busy === "add"} disabled={!form.title.trim()}>
              Add
            </Button>
          </div>
        </form>
      )}
      <ApiNotice error={error} />

      {topics.length === 0 ? (
        <EmptyState
          icon={<FileText className="size-4" />}
          title="No problems or use cases yet"
          action={
            <Button variant="primary" onClick={sync} loading={busy === "sync"}>
              Bring in from market map
            </Button>
          }
        >
          Each solved problem and each use case you can pitch now gets a page here, holding its blog, doc and code links, its threads and its posts.
        </EmptyState>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 pb-4 scroll-thin sm:mx-0 sm:px-0">
          <div className="flex gap-3" style={{ minWidth: TOPIC_STAGES.length * 260 }}>
            {TOPIC_STAGES.map((s) => {
              const items = shown.filter((t) => t.stage === s.key);
              return (
                <section key={s.key} aria-label={s.label} className="flex w-[260px] shrink-0 flex-col rounded-[14px] bg-surface-2 p-2">
                  <header className="px-1.5 pb-2 pt-1">
                    <div className="flex items-baseline justify-between">
                      <h2 className="text-[12.5px] font-[650] text-fg">{s.label}</h2>
                      <span className="num text-[11.5px] text-fg-3">{items.length}</span>
                    </div>
                    <p className="text-[11px] text-fg-3">{s.hint}</p>
                  </header>
                  <div className="space-y-2">
                    {items.map((t) => (
                      <TopicCard key={t.id} t={t} onOpen={() => onOpen(t.id)} />
                    ))}
                    {items.length === 0 && <p className="px-1.5 py-4 text-center text-[12px] text-fg-3">Nothing here.</p>}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function LinkPip({ label, url, live, icon }: { label: string; url: string | null; live: boolean; icon: React.ReactNode }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1", !url ? "text-fg-3" : live ? "text-ok" : "text-warn")}
      title={!url ? `No ${label.toLowerCase()} link yet` : live ? `${label} is live` : `${label} isn't live yet`}
    >
      {icon}
      {label}
      {url && live && <Check className="size-3" aria-hidden />}
    </span>
  );
}

function TopicCard({ t, onOpen }: { t: Topic; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="block w-full rounded-[12px] border border-line bg-surface p-3 text-left transition-colors hover:border-line-strong">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{t.kind === "problem" ? "Problem" : "Use case"}</span>
        {t.fit && <Chip tone={t.fit === "solved" || t.fit === "pitch_now" ? "ok" : "neutral"}>{FIT_LABEL[t.fit] ?? t.fit}</Chip>}
      </div>
      <div className="mt-1 line-clamp-2 text-[13px] font-[600] leading-snug text-fg">{t.title}</div>
      <div className="mt-2 flex flex-wrap gap-x-2.5 gap-y-1 text-[11.5px]">
        <LinkPip label="Blog" url={t.blog_url} live={t.blog_live} icon={<FileText className="size-3" aria-hidden />} />
        <LinkPip label="Code" url={t.code_url} live={t.code_live} icon={<Code2 className="size-3" aria-hidden />} />
        {t.doc_url && <LinkPip label="Doc" url={t.doc_url} live={t.doc_live} icon={<FileText className="size-3" aria-hidden />} />}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11.5px] text-fg-2">
        <span className="inline-flex items-center gap-1">
          <MessagesSquare className="size-3" aria-hidden /> {t.threads} threads{t.threads_to_review ? ` · ${t.threads_to_review} to review` : ""}
        </span>
        <span>
          {t.posts} posts{t.posts ? ` · ${t.posts_live} live` : ""}
        </span>
      </div>
    </button>
  );
}
