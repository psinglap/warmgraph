"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Tags as TagsIcon, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { ChipInput } from "@/components/ui/ChipInput";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { platformColor, platformLabel, TAG_GROUPS } from "@/lib/platforms";
import type { Platform } from "@/lib/types";
import type { SignalTagGroup, SignalTagRow as Tag } from "@/lib/types-signals";

const SEARCH_PLATFORMS: Platform[] = ["reddit", "hacker_news", "stack_overflow", "github", "devto", "youtube", "x", "linkedin", "hashnode"];

type Draft = Omit<Tag, "id" | "signals" | "asset_id"> & { id?: string; asset_id?: string | null };

const blank = (): Draft => ({
  name: "",
  group: "pain",
  priority: "medium",
  honest_only: false,
  active: true,
  phrases: [],
  excludes: [],
  platforms: ["reddit", "hacker_news", "stack_overflow", "github", "devto", "youtube", "x", "linkedin"],
  audience: [],
  context: [],
});

function payload(t: Draft) {
  return { name: t.name.trim(), group: t.group, priority: t.priority, honest_only: t.honest_only, active: t.active, phrases: t.phrases, excludes: t.excludes, platforms: t.platforms, asset_id: t.asset_id ?? null, audience: t.audience ?? [], context: t.context ?? [] };
}

export function TagsManager({ initial }: { initial: Tag[] }) {
  const toast = useToast();
  const [tags, setTags] = useState(initial);
  const [editing, setEditing] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [rowError, setRowError] = useState<NoticeError | null>(null);

  const grouped = useMemo(() => TAG_GROUPS.map((g) => ({ ...g, tags: tags.filter((t) => t.group === g.key) })).filter((g) => g.tags.length), [tags]);

  const toggleActive = async (t: Tag, active: boolean) => {
    setTags((xs) => xs.map((x) => (x.id === t.id ? { ...x, active } : x)));
    setRowError(null);
    try {
      await wg(`tags/${t.id}`, { method: "PUT", body: payload({ ...t, active }) });
    } catch (e) {
      setTags((xs) => xs.map((x) => (x.id === t.id ? { ...x, active: !active } : x)));
      setRowError(toNotice(e));
    }
  };

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    setError(null);
    try {
      const saved = editing.id
        ? await wg<Tag>(`tags/${editing.id}`, { method: "PUT", body: payload(editing) })
        : await wg<Tag>("tags", { method: "POST", body: payload(editing) });
      setTags((xs) => (editing.id ? xs.map((x) => (x.id === saved.id ? saved : x)) : [...xs, saved]));
      toast(editing.id ? "Tag saved" : "Tag added. The next scan will use it.");
      setEditing(null);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!editing?.id) return;
    if (!window.confirm(`Delete the tag “${editing.name}”? Conversations it found stay in your inbox.`)) return;
    setBusy(true);
    try {
      await wg(`tags/${editing.id}`, { method: "DELETE" });
      setTags((xs) => xs.filter((x) => x.id !== editing.id));
      toast("Tag deleted");
      setEditing(null);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-fg-2">Tags tell Warmgraph what to listen for. Each scan searches every active tag&apos;s phrases on its platforms.</p>
        <Button variant="primary" icon={<Plus className="size-3.5" />} onClick={() => { setError(null); setEditing(blank()); }}>
          New tag
        </Button>
      </div>
      <ApiNotice error={rowError} className="mb-3" />

      {tags.length === 0 ? (
        <Card>
          <EmptyState icon={<TagsIcon className="size-5" />} title="No tags yet">
            Add a tag with a few phrases your buyers use, and the next scan will look for them.
          </EmptyState>
        </Card>
      ) : (
        <div className="space-y-5">
          {grouped.map((g) => (
            <Card key={g.key} className="overflow-hidden">
              <div className="flex items-baseline justify-between gap-3 border-b border-line px-5 py-3">
                <div>
                  <h3 className="text-[14px] font-[650]">{g.label}</h3>
                  <p className="text-[12px] text-fg-3">{g.hint}</p>
                </div>
                <span className="num text-[12px] text-fg-3">{g.tags.length}</span>
              </div>
              <div className="overflow-x-auto scroll-thin">
                <table className="w-full min-w-[720px] text-left text-[13px]">
                  <thead>
                    <tr className="text-fg-3">
                      <th scope="col" className="eyebrow px-5 py-2 font-[600]">Tag</th>
                      <th scope="col" className="eyebrow px-3 py-2 font-[600]">Phrases</th>
                      <th scope="col" className="eyebrow px-3 py-2 font-[600]">Platforms</th>
                      <th scope="col" className="eyebrow px-3 py-2 text-right font-[600]">Found</th>
                      <th scope="col" className="eyebrow px-3 py-2 font-[600]">Active</th>
                      <th scope="col" className="w-12 px-3 py-2"><span className="sr-only">Edit</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {g.tags.map((t) => (
                      <tr key={t.id} className={cn("align-top", !t.active && "opacity-60")}>
                        <td className="px-5 py-3">
                          <div className="font-[600] text-fg">{t.name}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {t.priority === "high" && <Chip tone="lift">High priority</Chip>}
                            {t.honest_only && <Chip tone="outline">Help, don&apos;t pitch</Chip>}
                            {(t.audience?.length ?? 0) + (t.context?.length ?? 0) > 0 && (
                              <Chip tone="outline" title={[...(t.audience ?? []), ...(t.context ?? [])].join(", ")}>Own context words</Chip>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex max-w-[380px] flex-wrap gap-1">
                            {t.phrases.slice(0, 6).map((p) => (
                              <Chip key={p}>{p}</Chip>
                            ))}
                            {t.phrases.length > 6 && <span className="text-[11.5px] text-fg-3">+{t.phrases.length - 6} more</span>}
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex max-w-[160px] flex-wrap gap-1.5">
                            {t.platforms.map((p) => (
                              <PlatformDot key={p} platform={p} />
                            ))}
                          </div>
                        </td>
                        <td className="num px-3 py-3 text-right text-fg-2">{t.signals}</td>
                        <td className="px-3 py-3">
                          <Toggle checked={t.active} onChange={(v) => toggleActive(t, v)} label={`${t.name} active`} />
                        </td>
                        <td className="px-3 py-2">
                          <IconButton label={`Edit ${t.name}`} onClick={() => { setError(null); setEditing({ ...t }); }}>
                            <Pencil className="size-3.5" />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Drawer
        open={editing !== null}
        onClose={() => setEditing(null)}
        eyebrow={editing?.id ? "Edit tag" : "New tag"}
        title={editing?.name || "Untitled tag"}
        footer={
          <>
            {editing?.id && (
              <Button variant="danger" className="mr-auto" onClick={remove} disabled={busy} icon={<Trash2 className="size-3.5" />}>
                Delete
              </Button>
            )}
            <Button variant="ghost" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={save} loading={busy} disabled={!editing?.name.trim() || !editing?.phrases.length}>
              {editing?.id ? "Save tag" : "Add tag"}
            </Button>
          </>
        }
      >
        {editing && <TagForm value={editing} onChange={setEditing} error={error} />}
      </Drawer>
    </div>
  );
}

function TagForm({ value, onChange, error }: { value: Draft; onChange: (d: Draft) => void; error: NoticeError | null }) {
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => onChange({ ...value, [k]: v });
  return (
    <div className="space-y-5">
      <Field label="Name">{(id) => <Input id={id} value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Slow checkout" autoFocus />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Group">
          {(id) => (
            <Select id={id} value={value.group} onChange={(e) => set("group", e.target.value as SignalTagGroup)}>
              {TAG_GROUPS.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Priority">
          {(id) => (
            <Select id={id} value={value.priority} onChange={(e) => set("priority", e.target.value as Draft["priority"])}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label="Phrases" hint="What people actually write. Press Enter after each one.">
        {(id) => <ChipInput id={id} value={value.phrases} onChange={(v) => set("phrases", v)} placeholder="checkout is slow, timeouts at checkout…" />}
      </Field>
      <Field label="Exclude" hint="Skip conversations containing these words.">
        {(id) => <ChipInput id={id} value={value.excludes} onChange={(v) => set("excludes", v)} placeholder="hiring, job…" />}
      </Field>
      {value.group !== "us" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Audience words" hint="Who is talking. One must appear.">
            {(id) => <ChipInput id={id} value={value.audience} onChange={(v) => set("audience", v)} placeholder="e.g. developer, team…" />}
          </Field>
          <Field label="Context words" hint="What it is about. One must appear.">
            {(id) => <ChipInput id={id} value={value.context} onChange={(v) => set("context", v)} placeholder="e.g. database, API…" />}
          </Field>
          <p className="text-[12px] text-fg-3 sm:col-span-2">
            {value.audience.length + value.context.length > 0
              ? "This tag uses these words instead of your category words."
              : "Empty: your category words (Watchlist & topics) decide."}
          </p>
        </div>
      )}
      <fieldset>
        <legend className="mb-1.5 text-[12.5px] font-[600]">Platforms</legend>
        <div className="flex flex-wrap gap-1.5">
          {SEARCH_PLATFORMS.map((p) => {
            const on = value.platforms.includes(p);
            return (
              <button
                key={p}
                type="button"
                aria-pressed={on}
                onClick={() => set("platforms", on ? value.platforms.filter((x) => x !== p) : [...value.platforms, p])}
                className={cn("inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-[12px] font-[550]", on ? "border-fg-3 bg-surface-2 text-fg" : "border-line-strong text-fg-3")}
              >
                <span className="size-1.5 rounded-full" style={{ background: on ? platformColor(p) : "var(--text-3)" }} aria-hidden />
                {platformLabel(p)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="space-y-3 rounded-[12px] border border-line bg-surface-2 px-4 py-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[13px] font-[600]">Help, don&apos;t pitch</div>
            <p className="text-[12px] text-fg-2">Drafts for these conversations answer the question and leave the product out.</p>
          </div>
          <Toggle checked={value.honest_only} onChange={(v) => set("honest_only", v)} label="Help, don't pitch" />
        </div>
        <div className="flex items-start justify-between gap-4 border-t border-line pt-3">
          <div>
            <div className="text-[13px] font-[600]">Active</div>
            <p className="text-[12px] text-fg-2">Paused tags are kept but not searched.</p>
          </div>
          <Toggle checked={value.active} onChange={(v) => set("active", v)} label="Active" />
        </div>
      </div>
      <ApiNotice error={error} />
    </div>
  );
}
