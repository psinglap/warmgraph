"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Inbox as InboxIcon, Search } from "lucide-react";
import { FilterChip, NewMarker, RelevanceChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { Tabs } from "@/components/ui/Tabs";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { timeAgo } from "@/lib/format";
import { PLATFORM_ORDER, platformColor, platformLabel, TAG_GROUPS } from "@/lib/platforms";
import type { Signal, SignalList, SignalStatus } from "@/lib/types";
import { SignalDetail } from "./SignalDetail";

const STATUS_TABS: { key: SignalStatus; label: string }[] = [
  { key: "new", label: "New" },
  { key: "drafted", label: "Drafted" },
  { key: "engaged", label: "Engaged" },
  { key: "skipped", label: "Skipped" },
];

export function Inbox({ initial, initialStatus, initialPlatform, initialId, tagCount }: { initial: SignalList; initialStatus: string; initialPlatform: string | null; initialId: string | null; tagCount: number }) {
  const [status, setStatus] = useState(initialStatus);
  const [platform, setPlatform] = useState<string | null>(initialPlatform);
  const [relevance, setRelevance] = useState("");
  const [group, setGroup] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<SignalList>(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(initialId ?? initial.items[0]?.id ?? null);
  const [mobileDetail, setMobileDetail] = useState(Boolean(initialId));
  const first = useRef(true);
  const reqSeq = useRef(0);

  const load = useCallback(async () => {
    const seq = ++reqSeq.current;
    const qs = new URLSearchParams({ status });
    if (platform) qs.set("platform", platform);
    if (relevance) qs.set("relevance", relevance);
    if (group) qs.set("group", group);
    if (q.trim()) qs.set("q", q.trim());
    setLoading(true);
    setError(null);
    try {
      const res = await wg<SignalList>(`signals?${qs}`);
      if (seq !== reqSeq.current) return;
      setData(res);
      setSelectedId((cur) => (cur && res.items.some((s) => s.id === cur) ? cur : res.items[0]?.id ?? null));
    } catch (e) {
      if (seq === reqSeq.current) setError(toNotice(e));
    } finally {
      if (seq === reqSeq.current) setLoading(false);
    }
  }, [status, platform, relevance, group, q]);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

  useEffect(() => {
    const qs = new URLSearchParams();
    if (status !== "new") qs.set("status", status);
    if (platform) qs.set("platform", platform);
    if (selectedId) qs.set("id", selectedId);
    const s = qs.toString();
    window.history.replaceState(null, "", `/signals${s ? `?${s}` : ""}`);
  }, [status, platform, selectedId]);

  const statusCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of data.counts) m[c.status] = (m[c.status] ?? 0) + c.n;
    return m;
  }, [data.counts]);

  const platformCounts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of data.counts) if (c.status === status) m[c.platform] = (m[c.platform] ?? 0) + c.n;
    return m;
  }, [data.counts, status]);

  const platforms = PLATFORM_ORDER.filter((p) => platformCounts[p] || p === platform);
  const selected = data.items.find((s) => s.id === selectedId) ?? null;

  /** After an action, update the conversation in place; drop it from the list if it no longer matches the tab. */
  const onChanged = (s: Signal, opts?: { moved?: boolean }) => {
    setData((d) => {
      const idx = d.items.findIndex((x) => x.id === s.id);
      const counts = d.counts.map((c) => ({ ...c }));
      const prev = d.items[idx];
      if (prev && prev.status !== s.status) {
        const from = counts.find((c) => c.platform === s.platform && c.status === prev.status);
        if (from) from.n = Math.max(0, from.n - 1);
        const to = counts.find((c) => c.platform === s.platform && c.status === s.status);
        if (to) to.n += 1;
        else counts.push({ platform: s.platform, status: s.status, n: 1 });
      }
      if (opts?.moved && s.status !== status) {
        const items = d.items.filter((x) => x.id !== s.id);
        setSelectedId(items[Math.min(idx, items.length - 1)]?.id ?? null);
        return { items, counts };
      }
      return { items: d.items.map((x) => (x.id === s.id ? s : x)), counts };
    });
  };

  return (
    <div>
      <div className="mb-4 space-y-3">
        <Tabs
          size="sm"
          items={STATUS_TABS.map((t) => ({ ...t, count: statusCounts[t.key] ?? 0 }))}
          value={status}
          onChange={(k) => {
            setStatus(k);
            setPlatform(null);
          }}
        />
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={!platform} onClick={() => setPlatform(null)} count={statusCounts[status] ?? 0}>
            All platforms
          </FilterChip>
          {platforms.map((p) => (
            <FilterChip key={p} active={platform === p} onClick={() => setPlatform(platform === p ? null : p)} count={platformCounts[p] ?? 0} dot={platformColor(p)}>
              {platformLabel(p)}
            </FilterChip>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_150px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" aria-hidden />
            <Input aria-label="Search conversations" placeholder="Search conversations" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <Select aria-label="Tag group" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All tag groups</option>
            {TAG_GROUPS.map((g) => (
              <option key={g.key} value={g.key}>
                {g.label}
              </option>
            ))}
          </Select>
          <Select aria-label="Fit" value={relevance} onChange={(e) => setRelevance(e.target.value)}>
            <option value="">Any fit</option>
            <option value="high">High fit</option>
            <option value="medium">Medium fit</option>
            <option value="low">Low fit</option>
          </Select>
        </div>
      </div>

      <ApiNotice error={error} className="mb-3" />

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className={cn("min-w-0", mobileDetail && selected && "hidden lg:block")}>
          {data.items.length === 0 ? (
            <div className="card">
              <EmptyState icon={<InboxIcon className="size-5" />} title={status === "new" ? "No new conversations" : `Nothing ${STATUS_TABS.find((t) => t.key === status)?.label.toLowerCase()} yet`}>
                {status === "new"
                  ? tagCount
                    ? "Run a scan, or widen your filters, to find fresh conversations."
                    : "Add a few tags first so Warmgraph knows what to look for."
                  : "Conversations move here as you work through your inbox."}
              </EmptyState>
            </div>
          ) : (
            <ul className={cn("card divide-y divide-line overflow-hidden transition-opacity", loading && "opacity-60")} aria-label="Conversations" aria-busy={loading}>
              {data.items.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedId(s.id);
                      setMobileDetail(true);
                    }}
                    aria-current={s.id === selectedId ? "true" : undefined}
                    className={cn("relative block w-full px-4 py-3 text-left transition-colors hover:bg-surface-2", s.id === selectedId && "bg-surface-2")}
                  >
                    {s.id === selectedId && <span className="absolute inset-y-0 left-0 w-[3px] bg-main" aria-hidden />}
                    <div className="mb-1 flex items-center gap-2 text-[11.5px] text-fg-3">
                      <PlatformDot platform={s.platform} withLabel />
                      {s.author_name && <span className="truncate">· {s.author_name}</span>}
                      <span className="ml-auto shrink-0">{timeAgo(s.posted_at ?? s.found_at)}</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="line-clamp-2 flex-1 text-[13.5px] font-[600] text-fg">{s.title}</span>
                      {s.status === "new" && <NewMarker className="mt-1.5" />}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <RelevanceChip value={s.relevance} />
                      {s.draft?.body && <span className="text-[11.5px] text-fg-3">Draft ready</span>}
                      {s.account_name && <span className="text-[11.5px] text-fg-3">· {s.account_name}</span>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cn("min-w-0 lg:sticky lg:top-6", !(mobileDetail && selected) && "hidden lg:block")}>
          {selected ? (
            <SignalDetail key={selected.id} signal={selected} onChanged={onChanged} onBack={() => setMobileDetail(false)} />
          ) : (
            <div className="card">
              <EmptyState title="Pick a conversation">Its draft, context and why we found it show up here.</EmptyState>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
