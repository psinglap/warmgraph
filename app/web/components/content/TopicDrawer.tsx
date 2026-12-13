"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, MessagesSquare, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import { platformLabel, postStatusLabel } from "@/lib/platforms";
import type { Platform } from "@/lib/types";
import type { TopicDetail, TopicStage } from "@/lib/types-content";
import { FIT_LABEL, TOPIC_STAGES, threadStatusLabel } from "./util";

const LINKS = [
  { key: "blog", label: "Blog", live: "blog_live" },
  { key: "doc", label: "Doc", live: "doc_live" },
  { key: "code", label: "Code", live: "code_live" },
] as const;
const CHANNELS: Platform[] = ["web", "github", "linkedin", "x", "reddit", "hacker_news", "stack_overflow", "devto", "youtube"];

type Form = {
  title: string; stage: TopicStage; core_message: string; blog_url: string; doc_url: string; code_url: string; preview_url: string; brief_url: string;
  blog_live: boolean; doc_live: boolean; code_live: boolean;
};

function formOf(t: TopicDetail): Form {
  return {
    title: t.title, stage: t.stage, core_message: t.core_message ?? "", blog_url: t.blog_url ?? "", doc_url: t.doc_url ?? "",
    code_url: t.code_url ?? "", preview_url: t.preview_url ?? "", brief_url: t.brief_url ?? "",
    blog_live: t.blog_live, doc_live: t.doc_live, code_live: t.code_live,
  };
}

export function TopicDrawer({ topicId, onClose, onOpenPost, onWrite, onNewPost }: {
  topicId: string; onClose: () => void; onOpenPost: (id: string) => void; onWrite: (topicId: string) => void; onNewPost: (topicId: string) => void;
}) {
  const toast = useToast();
  const [topic, setTopic] = useState<TopicDetail | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saved, setSaved] = useState<Form | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);

  const apply = useCallback((t: TopicDetail) => {
    setTopic(t);
    setForm(formOf(t));
    setSaved(formOf(t));
  }, []);
  const load = useCallback(() => wg<TopicDetail>(`hub/topics/${topicId}`).then(apply).catch((e) => setError(toNotice(e))), [topicId, apply]);
  useEffect(() => {
    let alive = true;
    wg<TopicDetail>(`hub/topics/${topicId}`)
      .then((t) => alive && apply(t))
      .catch((e) => alive && setError(toNotice(e)));
    return () => {
      alive = false;
    };
  }, [topicId, apply]);

  const dirty = form && saved && JSON.stringify(form) !== JSON.stringify(saved);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    if (!form || !saved) return;
    const body: Record<string, unknown> = {};
    (Object.keys(form) as (keyof Form)[]).forEach((k) => {
      if (form[k] !== saved[k]) body[k] = typeof form[k] === "string" ? (form[k] as string).trim() || null : form[k];
    });
    setBusy("save");
    setError(null);
    try {
      const r = await wg<{ changed: { posts: number; threads: number; released_threads?: number }; drafts: { written: number; error?: string } | null }>(
        `hub/topics/${topicId}`,
        { method: "PATCH", body },
      );
      const bits = [
        r.changed.posts ? `${r.changed.posts} posts updated` : "",
        r.changed.threads ? `${r.changed.threads} thread drafts updated` : "",
        r.changed.released_threads ? `${r.changed.released_threads} threads ready to review` : "",
        r.drafts?.written ? `${r.drafts.written} comment drafts written` : "",
      ].filter(Boolean);
      toast(bits.length ? `Saved. ${bits.join(", ")}.` : "Saved");
      if (r.drafts?.error) setError({ message: r.drafts.error, noModel: /model/i.test(r.drafts.error) });
      await load();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const action = async (label: string, path: string, msg: (r: Record<string, unknown>) => string) => {
    setBusy(label);
    setError(null);
    try {
      const r = await wg<Record<string, unknown>>(path, { body: {} });
      toast(msg(r));
      await load();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    if (!confirm("Delete this page? Its posts and threads stay, without the link to it.")) return;
    setBusy("delete");
    try {
      await wg(`hub/topics/${topicId}`, { method: "DELETE" });
      toast("Deleted");
      onClose();
    } catch (e) {
      setError(toNotice(e));
      setBusy(null);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      width={720}
      eyebrow={topic ? (topic.kind === "problem" ? "Problem" : "Use case") : "Loading"}
      title={topic?.title ?? "…"}
      footer={
        topic && (
          <>
            <Button variant="ghost" className="mr-auto text-crit" onClick={remove} loading={busy === "delete"} icon={<Trash2 className="size-3.5" />}>
              Delete
            </Button>
            <Button onClick={() => onNewPost(topicId)} icon={<Plus className="size-3.5" />}>New post</Button>
            <Button onClick={() => onWrite(topicId)} icon={<Sparkles className="size-3.5" />}>Write a post</Button>
            <Button variant="primary" onClick={save} loading={busy === "save"} disabled={!dirty}>Save</Button>
          </>
        )
      }
    >
      {!topic || !form ? (
        error ? <ApiNotice error={error} /> : <Skeleton className="h-64" />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-fg-2">
            {topic.fit && <Chip tone={topic.fit === "solved" || topic.fit === "pitch_now" ? "ok" : "neutral"}>{FIT_LABEL[topic.fit] ?? topic.fit}</Chip>}
            <span>{topic.threads} threads</span>
            <span>·</span>
            <span>{topic.posts} posts ({topic.posts_live} live)</span>
            {topic.links_checked_at && <span className="text-fg-3">· links checked {fmtDate(topic.links_checked_at)}</span>}
          </div>
          {topic.fit_note && <p className="text-[12.5px] text-fg-2">{topic.fit_note}</p>}
          <ApiNotice error={error} />

          <section className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
              <Field label="Name">{(id) => <Input id={id} value={form.title} onChange={(e) => set("title", e.target.value)} />}</Field>
              <Field label="Stage">
                {(id) => (
                  <Select id={id} value={form.stage} onChange={(e) => set("stage", e.target.value as TopicStage)}>
                    {TOPIC_STAGES.map((s) => (
                      <option key={s.key} value={s.key}>{s.label}</option>
                    ))}
                  </Select>
                )}
              </Field>
            </div>
            {form.stage === "content_in_progress" && saved?.stage !== "content_in_progress" && (
              <Notice tone="ai">Saving at this stage writes a help-first draft comment for each of its threads that has none yet.</Notice>
            )}
            <Field label="Core message" hint="The one thing every post on this says.">
              {(id) => <Textarea id={id} rows={2} value={form.core_message} onChange={(e) => set("core_message", e.target.value)} />}
            </Field>
          </section>

          <section>
            <div className="eyebrow mb-1">Links</div>
            <p className="mb-3 text-[12.5px] text-fg-2">
              The one place these links live. Change one here and every connected post and thread draft follows. Warmgraph checks them every few hours and marks them live once anyone can open them.
            </p>
            <div className="space-y-2.5">
              {LINKS.map((l) => {
                const url = form[`${l.key}_url` as keyof Form] as string;
                const live = form[l.live as keyof Form] as boolean;
                return (
                  <div key={l.key} className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
                    <Field label={l.label}>
                      {(id) => (
                        <div className="flex items-center gap-2">
                          <Input id={id} type="url" value={url} onChange={(e) => set(`${l.key}_url` as keyof Form, e.target.value as never)} placeholder="https://…" />
                          {url && (
                            <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Open the ${l.label.toLowerCase()} in a new tab`} className="shrink-0 rounded-[8px] p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg">
                              <ExternalLink className="size-3.5" />
                            </a>
                          )}
                        </div>
                      )}
                    </Field>
                    <div className="flex h-9 items-center">
                      <Toggle checked={live} disabled={!url} onChange={(v) => set(l.live as keyof Form, v as never)} label={`${l.label} is live`} showLabel />
                    </div>
                  </div>
                );
              })}
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Preview" hint="Internal review page.">{(id) => <Input id={id} type="url" value={form.preview_url} onChange={(e) => set("preview_url", e.target.value)} placeholder="https://…" />}</Field>
                <Field label="Why it matters brief">{(id) => <Input id={id} type="url" value={form.brief_url} onChange={(e) => set("brief_url", e.target.value)} placeholder="https://…" />}</Field>
              </div>
            </div>
          </section>

          <section>
            <div className="eyebrow mb-2">Channels covered</div>
            <div className="flex flex-wrap gap-1.5">
              {CHANNELS.map((p) => (
                <Chip key={p} tone={topic.channels.includes(p) ? "ok" : "outline"}>{p === "web" ? "Blog / docs" : platformLabel(p)}</Chip>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="eyebrow">Posts</div>
            </div>
            {topic.post_list.length === 0 ? (
              <p className="text-[12.5px] text-fg-3">No posts on this yet.</p>
            ) : (
              <ul className="divide-y divide-line rounded-[12px] border border-line">
                {topic.post_list.map((p) => (
                  <li key={p.id}>
                    <button type="button" onClick={() => onOpenPost(p.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-surface-2">
                      <PlatformDot platform={p.platform} />
                      <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{p.title}</span>
                      <Chip tone={p.status === "published" ? "ok" : "neutral"}>{postStatusLabel(p.status)}</Chip>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="eyebrow">Threads</div>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => action("find", `hub/topics/${topicId}/find-threads`, (r) => `Found ${r.kept} open threads (${r.new} new)`)} loading={busy === "find"} icon={<Search className="size-3.5" />}>
                  Find threads
                </Button>
                <Button size="sm" onClick={() => action("drafts", `hub/topics/${topicId}/write-drafts`, (r) => `${r.written} drafts written`)} loading={busy === "drafts"} icon={<Sparkles className="size-3.5" />} disabled={!topic.threads}>
                  Write drafts
                </Button>
              </div>
            </div>
            {topic.thread_list.length === 0 ? (
              <p className="text-[12.5px] text-fg-3">No threads yet. “Find threads” looks at the market map’s example issues and searches GitHub, Stack Overflow, Hacker News and Reddit for open ones from the last 12 months.</p>
            ) : (
              <ul className="divide-y divide-line rounded-[12px] border border-line">
                {topic.thread_list.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-3 py-2">
                    <PlatformDot platform={t.platform} />
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-[13px] text-fg hover:underline">
                      {t.title}
                    </a>
                    {t.competitor_owned && <Chip tone="warn" title="Help only, no product line, no link">Competitor’s repo</Chip>}
                    <Link href={`/content?tab=threads&thread=${t.id}`} className="shrink-0" aria-label={`Open the draft for ${t.title}`}>
                      <Chip tone={t.status === "to_review" ? "lift" : t.status === "posted" ? "ok" : "neutral"}>
                        <span className="inline-flex items-center gap-1">
                          <MessagesSquare className="size-3" aria-hidden /> {threadStatusLabel(t.status)}
                        </span>
                      </Chip>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </Drawer>
  );
}
