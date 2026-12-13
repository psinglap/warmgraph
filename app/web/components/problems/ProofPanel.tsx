"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookOpen, Code2, FilePlus2, Megaphone, Pencil } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { postStatusLabel } from "@/lib/platforms";
import type { ProblemDetail } from "@/lib/types-market";
import { Ext } from "./meta";

type LinkKey = "blog" | "doc" | "code" | "brief";
const LINKS: { key: LinkKey; label: string; hint: string }[] = [
  { key: "blog", label: "Blog", hint: "The write-up on the company blog" },
  { key: "doc", label: "Doc", hint: "The docs page that shows how" },
  { key: "code", label: "Code", hint: "The GitHub repo people can run" },
  { key: "brief", label: "Why it matters", hint: "The brief: how often it comes up and what was measured" },
];
// Channels whose drafts are posts (blog, docs and GitHub have their own actions).
const ASSET_CARDS = new Set(["blog", "docs", "github"]);

/** Proof & drafts: Blog / Doc / Code / Why it matters links with live state, and draft actions (drafts only). */
export function ProofPanel({ item }: { item: ProblemDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const [editing, setEditing] = useState<LinkKey | null>(null);
  const [url, setUrl] = useState("");
  const [live, setLive] = useState(false);
  const channels = item.channels.filter((c) => c.enabled && !ASSET_CARDS.has(c.card));

  const ensureTopic = async (): Promise<string> => {
    if (item.topic_id) return item.topic_id;
    const r = await wg<{ topic_id: string }>(`market/problems/${item.id}/track`, { body: {} });
    return r.topic_id;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const draft = (key: string, specs: { platform: string; asset_type: string }[], what: string) =>
    run(key, async () => {
      const topic_id = await ensureTopic();
      const res = await Promise.allSettled(specs.map((s) => wg("posts/generate", { body: { ...s, topic_id } })));
      const ok = res.filter((r) => r.status === "fulfilled").length;
      const failed = res.find((r): r is PromiseRejectedResult => r.status === "rejected");
      if (ok) toast(`${ok} ${what} ${ok === 1 ? "draft" : "drafts"} saved for review`);
      if (failed) setError(toNotice(failed.reason));
      router.refresh();
    });

  const startEdit = (k: LinkKey) => {
    setEditing(k);
    setUrl((item[`${k}_url`] as string | null) ?? "");
    setLive(k === "brief" ? false : Boolean(item[`${k}_live` as "blog_live"]));
  };

  const save = (k: LinkKey) =>
    run(`save-${k}`, async () => {
      const topic_id = await ensureTopic();
      const body: Record<string, unknown> = { [`${k}_url`]: url.trim() };
      if (k !== "brief") body[`${k}_live`] = Boolean(url.trim()) && live;
      await wg(`hub/topics/${topic_id}`, { method: "PATCH", body });
      toast(`${LINKS.find((l) => l.key === k)?.label} link saved; connected posts and thread drafts follow it`);
      setEditing(null);
      router.refresh();
    });

  return (
    <Card>
      <CardHeader eyebrow="Proof & drafts" title="What we can point people to" hint="Every post and thread draft on this page uses these links." />
      <ApiNotice error={error} className="mx-5 mb-3" />
      <ul className="divide-y divide-line border-y border-line">
        {LINKS.map((l) => {
          const href = item[`${l.key}_url`] as string | null;
          const isLive = l.key === "brief" ? Boolean(href) : Boolean(item[`${l.key}_live` as "blog_live"]);
          return (
            <li key={l.key} className="px-5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="w-24 shrink-0 text-[12.5px] font-[650] text-fg">{l.label}</span>
                <span className="min-w-0 flex-1 truncate text-[12.5px]">
                  {href ? <Ext href={href}>{href.replace(/^https?:\/\/(www\.)?/, "")}</Ext> : <span className="text-fg-3">Not linked yet</span>}
                </span>
                {href && l.key !== "brief" && <Chip tone={isLive ? "ok" : "warn"}>{isLive ? "Live" : "Not live"}</Chip>}
                <button type="button" onClick={() => (editing === l.key ? setEditing(null) : startEdit(l.key))} aria-label={`Edit ${l.label} link`} className="rounded-md p-1 text-fg-3 hover:bg-surface-2 hover:text-fg">
                  <Pencil className="size-3.5" />
                </button>
              </div>
              {editing === l.key && (
                <form
                  className="mt-2 space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    save(l.key);
                  }}
                >
                  <Input aria-label={`${l.label} URL`} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
                  <div className="flex items-center justify-between gap-2">
                    {l.key !== "brief" ? <Toggle checked={live} onChange={setLive} label="It's live" showLabel disabled={!url.trim()} /> : <span className="text-[12px] text-fg-3">{l.hint}</span>}
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                        Cancel
                      </Button>
                      <Button size="sm" variant="primary" type="submit" loading={busy === `save-${l.key}`}>
                        Save
                      </Button>
                    </div>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
      <div className="space-y-2 px-5 py-4">
        <div className="eyebrow">Draft with AI · saved as drafts for review</div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon={<BookOpen className="size-3.5" />} loading={busy === "blog"} disabled={!!busy} onClick={() => draft("blog", [{ platform: "web", asset_type: "blog" }], "blog")}>
            Draft blog
          </Button>
          <Button size="sm" icon={<Code2 className="size-3.5" />} loading={busy === "code"} disabled={!!busy} onClick={() => draft("code", [{ platform: "github", asset_type: "code" }], "GitHub README")}>
            Draft GitHub use-case README
          </Button>
          <Button
            size="sm"
            icon={<Megaphone className="size-3.5" />}
            loading={busy === "posts"}
            disabled={!!busy || !channels.length}
            title={channels.length ? channels.map((c) => c.label).join(", ") : "No social channels are enabled in Content"}
            onClick={() => draft("posts", channels.map((c) => ({ platform: c.platform, asset_type: "post" })), "post")}
          >
            Draft posts for {channels.length} enabled {channels.length === 1 ? "channel" : "channels"}
          </Button>
        </div>
        {!item.topic_id && <p className="text-[12px] text-fg-3">Drafting or adding a link gives this {item.kind === "use_case" ? "use case" : "problem"} its own page first.</p>}
      </div>
      {item.post_list.length > 0 && (
        <div className="border-t border-line px-5 py-3">
          <div className="eyebrow mb-1.5">On this {item.kind === "use_case" ? "use case" : "problem"} · {item.post_list.length}</div>
          <ul className="space-y-1">
            {item.post_list.slice(0, 12).map((p) => (
              <li key={p.id} className="flex min-w-0 items-center gap-2 text-[12.5px]">
                <PlatformDot platform={p.platform} />
                <Link href={`/content/${p.card}`} className="min-w-0 flex-1 truncate text-fg hover:underline">
                  {p.title}
                </Link>
                <Chip tone={p.status === "published" ? "ok" : p.status === "draft" || p.status === "idea" ? "outline" : "neutral"}>{postStatusLabel(p.status)}</Chip>
                <span className="shrink-0 text-[11px] text-fg-3">{timeAgo(p.updated_at)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!item.post_list.length && item.topic_id && (
        <div className="flex items-center gap-2 border-t border-line px-5 py-3 text-[12.5px] text-fg-3">
          <FilePlus2 className="size-3.5" aria-hidden /> No drafts yet.
        </div>
      )}
    </Card>
  );
}
