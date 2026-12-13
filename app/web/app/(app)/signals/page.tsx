import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/Card";
import { LinkTabs } from "@/components/ui/Tabs";
import { Notice } from "@/components/ui/Notice";
import { RunNowButton } from "@/components/signals/RunNowButton";
import { Inbox } from "@/components/signals/Inbox";
import { TagsManager } from "@/components/signals/TagsManager";
import { WatchlistTopics } from "@/components/signals/WatchlistTopics";
import { RunsList } from "@/components/signals/RunsList";
import { apiSafe } from "@/lib/api";
import type { SignalList, SignalRun, Tag, WatchTarget } from "@/lib/types";
import type { SignalTagRow } from "@/lib/types-signals";

export const metadata: Metadata = { title: "Signals" };

const TABS = [
  { key: "inbox", label: "Inbox" },
  { key: "tags", label: "Tags" },
  { key: "watch", label: "Watchlist & topics" },
  { key: "runs", label: "Runs" },
];

export default async function SignalsPage({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; platform?: string; id?: string }> }) {
  const sp = await searchParams;
  const tab = TABS.some((t) => t.key === sp.tab) ? sp.tab! : "inbox";

  return (
    <div>
      <PageHeader title="Signals" sub="Every platform in one inbox. Platforms are filters, not separate places to check." actions={<RunNowButton />} />
      <LinkTabs className="mb-5" value={tab} items={TABS.map((t) => ({ ...t, href: t.key === "inbox" ? "/signals" : `/signals?tab=${t.key}` }))} />
      {tab === "inbox" && <InboxTab status={sp.status} platform={sp.platform} id={sp.id} />}
      {tab === "tags" && <TagsTab />}
      {tab === "watch" && <WatchTab />}
      {tab === "runs" && <RunsTab />}
    </div>
  );
}

const STATUSES = ["new", "drafted", "engaged", "skipped"];

async function InboxTab({ status, platform, id }: { status?: string; platform?: string; id?: string }) {
  const st = STATUSES.includes(status ?? "") ? status! : "new";
  const qs = new URLSearchParams({ status: st });
  if (platform) qs.set("platform", platform);
  const [list, tags] = await Promise.all([apiSafe<SignalList>(`/v1/signals?${qs}`), apiSafe<Tag[]>("/v1/tags")]);
  if (!list.data) return <Notice tone="warn">{list.error}</Notice>;
  return <Inbox initial={list.data} initialStatus={st} initialPlatform={platform ?? null} initialId={id ?? null} tagCount={tags.data?.length ?? 0} />;
}

async function TagsTab() {
  const tags = await apiSafe<SignalTagRow[]>("/v1/tags");
  if (!tags.data) return <Notice tone="warn">{tags.error}</Notice>;
  return <TagsManager initial={tags.data} />;
}

async function WatchTab() {
  const [watch, topics, terms] = await Promise.all([
    apiSafe<WatchTarget[]>("/v1/watch"),
    apiSafe<{ platform: string; topics: string[] }[]>("/v1/topics"),
    apiSafe<{ strong: string[]; context: string[] }>("/v1/category-terms"),
  ]);
  const error = watch.error || topics.error || terms.error;
  if (error) return <Notice tone="warn">{error}</Notice>;
  return <WatchlistTopics watch={watch.data ?? []} topics={topics.data ?? []} terms={terms.data ?? { strong: [], context: [] }} />;
}

async function RunsTab() {
  const runs = await apiSafe<SignalRun[]>("/v1/signals-runs?limit=15");
  if (!runs.data) return <Notice tone="warn">{runs.error}</Notice>;
  return <RunsList runs={runs.data} />;
}
