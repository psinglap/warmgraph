"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { Asset } from "@/lib/types";

const KINDS: Asset["kind"][] = ["blog", "doc", "repo", "video", "page"];
const KIND_LABEL: Record<Asset["kind"], string> = { blog: "Blog", doc: "Docs", repo: "Repo", video: "Video", page: "Page" };

export function AssetsTable({ assets: initial }: { assets: Asset[] }) {
  const router = useRouter();
  const toast = useToast();
  const [assets, setAssets] = useState(initial);
  const [kind, setKind] = useState("");
  const [onlyWaiting, setOnlyWaiting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ kind: "blog" as Asset["kind"], title: "", url: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const setLive = async (a: Asset, is_live: boolean) => {
    setAssets((xs) => xs.map((x) => (x.id === a.id ? { ...x, is_live } : x)));
    setError(null);
    try {
      await wg(`assets/${a.id}`, { method: "PATCH", body: { kind: a.kind, title: a.title, url: a.url, is_live } });
      toast(is_live ? `${a.title} is live${a.waiting_posts ? `; ${a.waiting_posts} posts can go out` : ""}` : `${a.title} marked not live`);
      router.refresh();
    } catch (e) {
      setAssets((xs) => xs.map((x) => (x.id === a.id ? { ...x, is_live: !is_live } : x)));
      setError(toNotice(e));
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await wg<{ id: string }>("assets", { body: { kind: form.kind, title: form.title.trim(), url: form.url.trim() || null, is_live: false } });
      setAssets((xs) => [...xs, { id: r.id, kind: form.kind, title: form.title.trim(), url: form.url.trim() || null, is_live: false, live_checked_at: null, waiting_posts: 0 }]);
      setForm({ kind: form.kind, title: "", url: "" });
      setAdding(false);
      toast("Asset added");
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  const shown = assets.filter((a) => (!kind || a.kind === kind) && (!onlyWaiting || a.waiting_posts > 0));
  const counts = Object.fromEntries(KINDS.map((k) => [k, assets.filter((a) => a.kind === k).length]));

  return (
    <Card>
      <CardHeader
        title="Assets"
        hint="Blogs, docs and repos that posts link to. A post waits until its asset is live."
        action={
          !adding && (
            <Button size="sm" onClick={() => setAdding(true)} icon={<Plus className="size-3.5" />}>
              Add asset
            </Button>
          )
        }
      />
      {adding && (
        <form onSubmit={add} className="mx-5 mb-4 grid gap-2 rounded-[12px] border border-line bg-surface-2 p-3 sm:grid-cols-[120px_1fr_1fr_auto_auto]">
          <Select aria-label="Kind" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Asset["kind"] })}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {KIND_LABEL[k]}
              </option>
            ))}
          </Select>
          <Input autoFocus aria-label="Title" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input aria-label="URL" placeholder="https://…" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <Button type="submit" variant="primary" loading={busy} disabled={!form.title.trim()}>
            Add
          </Button>
          <Button variant="ghost" onClick={() => setAdding(false)}>
            Cancel
          </Button>
        </form>
      )}
      <div className="flex flex-wrap gap-2 px-5 pb-3">
        <FilterChip active={!kind} onClick={() => setKind("")} count={assets.length}>
          All
        </FilterChip>
        {KINDS.filter((k) => counts[k]).map((k) => (
          <FilterChip key={k} active={kind === k} onClick={() => setKind(kind === k ? "" : k)} count={counts[k]}>
            {KIND_LABEL[k]}
          </FilterChip>
        ))}
        <FilterChip active={onlyWaiting} onClick={() => setOnlyWaiting(!onlyWaiting)}>
          Posts waiting
        </FilterChip>
      </div>
      {error && <ApiNotice error={error} className="mx-5 mb-3" />}
      {shown.length === 0 ? (
        <EmptyState icon={<FileText className="size-4" />} title={assets.length ? "Nothing matches these filters" : "No assets yet"}>
          {assets.length ? "Clear a filter to see more." : "Add the blog posts and docs your posts point to, so nothing goes live before they do."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <thead>
              <tr className="border-y border-line">
                {["Kind", "Title", "Live", "Posts waiting"].map((h) => (
                  <th key={h} scope="col" className="eyebrow px-5 py-2.5 font-[600]">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="px-5 py-2.5">
                    <Chip tone="outline">{KIND_LABEL[a.kind]}</Chip>
                  </td>
                  <td className="max-w-[420px] px-5 py-2.5">
                    <div className="truncate font-[550] text-fg">{a.title}</div>
                    {a.url && (
                      <a href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 truncate text-[12px] text-fg-3 hover:text-fg-2">
                        <span className="truncate">{a.url.replace(/^https?:\/\//, "")}</span> <ExternalLink className="size-3 shrink-0" aria-hidden />
                      </a>
                    )}
                  </td>
                  <td className="px-5 py-2.5">
                    <Toggle checked={a.is_live} onChange={(v) => setLive(a, v)} label={`${a.title} is live`} />
                  </td>
                  <td className="num px-5 py-2.5">{a.waiting_posts ? <span className="font-[600] text-warn">{a.waiting_posts}</span> : <span className="text-fg-3">0</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
