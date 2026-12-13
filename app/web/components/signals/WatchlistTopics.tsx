"use client";

import { useState } from "react";
import { Eye, Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { ChipInput } from "@/components/ui/ChipInput";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { WatchTarget } from "@/lib/types";

const KINDS: { key: WatchTarget["kind"]; label: string; hint: string }[] = [
  { key: "own", label: "Your accounts", hint: "Replies to your own posts land in the inbox." },
  { key: "competitor", label: "Competitors", hint: "What they post, so you can join the conversation." },
  { key: "account", label: "Target accounts", hint: "Companies you want to reach." },
  { key: "creator", label: "Creators", hint: "People whose audience overlaps yours." },
];

const WATCH_PLATFORMS = [
  { key: "x", label: "X" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "rss", label: "RSS feed" },
  { key: "youtube", label: "YouTube" },
  { key: "github", label: "GitHub" },
];

const TOPIC_PLATFORMS: { key: "stack_overflow" | "devto" | "reddit"; label: string; hint: string; placeholder: string }[] = [
  { key: "stack_overflow", label: "Stack Overflow tags", hint: "New questions under these tags. Tags with their own audience or context words add those too.", placeholder: "postgresql" },
  { key: "devto", label: "dev.to tags", hint: "Fresh articles under these tags. Tags with their own audience or context words add those too.", placeholder: "webdev" },
  { key: "reddit", label: "Subreddits", hint: "Without the r/.", placeholder: "dataengineering" },
];

export function WatchlistTopics({ watch, topics, terms }: { watch: WatchTarget[]; topics: { platform: string; topics: string[] }[]; terms: { strong: string[]; context: string[] } }) {
  return (
    <div className="space-y-6">
      <Watchlist initial={watch} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Topics initial={topics} />
        <CategoryTerms initial={terms} />
      </div>
    </div>
  );
}

function Watchlist({ initial }: { initial: WatchTarget[] }) {
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [platform, setPlatform] = useState("x");
  const [handle, setHandle] = useState("");
  const [kind, setKind] = useState<WatchTarget["kind"]>("competitor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handle.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await wg<{ id: string }>("watch", { body: { platform, url_or_handle: handle.trim(), kind } });
      setItems((xs) => [...xs.filter((x) => x.id !== r.id), { id: r.id, platform: platform as WatchTarget["platform"], url_or_handle: handle.trim(), kind, active: true, competitor_id: null, competitor_name: null }]);
      setHandle("");
      toast("Added to your watchlist");
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (w: WatchTarget) => {
    setItems((xs) => xs.filter((x) => x.id !== w.id));
    try {
      await wg(`watch/${w.id}`, { method: "DELETE" });
    } catch (err) {
      setItems((xs) => [...xs, w]);
      setError(toNotice(err));
    }
  };

  return (
    <Card>
      <CardHeader title="Watchlist" hint="Accounts and feeds Warmgraph checks on every scan." />
      <form onSubmit={add} className="grid gap-2 border-b border-line px-5 pb-4 sm:grid-cols-[130px_minmax(0,1fr)_150px_auto]">
        <Select aria-label="Platform" value={platform} onChange={(e) => setPlatform(e.target.value)}>
          {WATCH_PLATFORMS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </Select>
        <Input aria-label="Profile URL, handle or feed URL" placeholder={platform === "rss" ? "https://example.com/feed.xml" : "https://x.com/handle or @handle"} value={handle} onChange={(e) => setHandle(e.target.value)} />
        <Select aria-label="Whose account" value={kind} onChange={(e) => setKind(e.target.value as WatchTarget["kind"])}>
          {KINDS.map((k) => (
            <option key={k.key} value={k.key}>
              {k.label}
            </option>
          ))}
        </Select>
        <Button type="submit" variant="primary" loading={busy} disabled={!handle.trim()} icon={!busy && <Plus className="size-3.5" />}>
          Add
        </Button>
      </form>
      <ApiNotice error={error} className="mx-5 mt-3" />
      {items.length === 0 ? (
        <EmptyState icon={<Eye className="size-5" />} title="Nothing on your watchlist">
          Add your own profiles first, so replies to you never slip by.
        </EmptyState>
      ) : (
        <div className="grid gap-x-8 gap-y-5 px-5 py-4 md:grid-cols-2">
          {KINDS.map((k) => {
            const list = items.filter((x) => x.kind === k.key);
            if (!list.length) return null;
            return (
              <section key={k.key}>
                <div className="eyebrow mb-0.5">{k.label}</div>
                <p className="mb-2 text-[12px] text-fg-3">{k.hint}</p>
                <ul className="divide-y divide-line rounded-[10px] border border-line">
                  {list.map((w) => (
                    <li key={w.id} className="flex items-center gap-2.5 px-3 py-1.5">
                      <PlatformDot platform={w.platform} />
                      <a href={w.url_or_handle.startsWith("http") ? w.url_or_handle : undefined} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-[13px] text-fg hover:underline">
                        {w.url_or_handle.replace(/^https?:\/\/(www\.)?/, "")}
                      </a>
                      {w.competitor_name && <span className="text-[11.5px] text-fg-3">{w.competitor_name}</span>}
                      <IconButton label={`Stop watching ${w.url_or_handle}`} onClick={() => remove(w)} className="size-7">
                        <Trash2 className="size-3.5" />
                      </IconButton>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Card>
  );
}

function Topics({ initial }: { initial: { platform: string; topics: string[] }[] }) {
  return (
    <Card>
      <CardHeader title="Topics" hint="Where Warmgraph browses for new questions, beyond your tag phrases." />
      <div className="space-y-5 px-5 pb-5">
        {TOPIC_PLATFORMS.map((p) => (
          <TopicEditor key={p.key} platform={p.key} label={p.label} hint={p.hint} placeholder={p.placeholder} initial={initial.find((t) => t.platform === p.key)?.topics ?? []} />
        ))}
      </div>
    </Card>
  );
}

function TopicEditor({ platform, label, hint, placeholder, initial }: { platform: string; label: string; hint: string; placeholder: string; initial: string[] }) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const dirty = value.join("|") !== saved.join("|");
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg("topics", { method: "PUT", body: { platform, topics: value } });
      setSaved(value);
      toast(`${label} saved`);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div>
      <Field label={label} hint={hint}>
        {(id) => <ChipInput id={id} value={value} onChange={setValue} placeholder={placeholder} />}
      </Field>
      <ApiNotice error={error} className="mt-2" />
      {dirty && (
        <div className="mt-2 flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setValue(saved)}>
            Undo changes
          </Button>
          <Button size="sm" variant="primary" onClick={save} loading={busy}>
            Save
          </Button>
        </div>
      )}
    </div>
  );
}

function CategoryTerms({ initial }: { initial: { strong: string[]; context: string[] } }) {
  const toast = useToast();
  const [saved, setSaved] = useState(initial);
  const [strong, setStrong] = useState(initial.strong);
  const [context, setContext] = useState(initial.context);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const dirty = strong.join("|") !== saved.strong.join("|") || context.join("|") !== saved.context.join("|");
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg("category-terms", { method: "PUT", body: { strong, context } });
      setSaved({ strong, context });
      toast("Category terms saved");
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card>
      <CardHeader title="Category terms" hint="A conversation must be about your category to be kept. These words decide that, except for tags with their own context words." />
      <div className="space-y-5 px-5 pb-5">
        <Field label="Strong terms" hint="One of these alone puts a conversation in your category.">
          {(id) => <ChipInput id={id} value={strong} onChange={setStrong} placeholder="payments api, checkout…" />}
        </Field>
        <Field label="Context terms" hint="One must also appear in the post. Leave empty to skip this check.">
          {(id) => <ChipInput id={id} value={context} onChange={setContext} placeholder="latency, outage…" />}
        </Field>
        <ApiNotice error={error} />
        {dirty && (
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => { setStrong(saved.strong); setContext(saved.context); }}>
              Undo changes
            </Button>
            <Button size="sm" variant="primary" onClick={save} loading={busy}>
              Save terms
            </Button>
          </div>
        )}
      </div>
    </Card>
  );
}
