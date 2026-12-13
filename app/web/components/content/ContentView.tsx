"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowUpRight, Plus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { LinkTabs } from "@/components/ui/Tabs";
import { wg } from "@/lib/client";
import type { Analytics, Asset } from "@/lib/types";
import type { HubPost, NeedsYou, PlatformCard, Thread, Topic } from "@/lib/types-content";
import { AnalyticsView } from "./AnalyticsView";
import { AssetsTable } from "./AssetsTable";
import { CalendarView } from "./CalendarView";
import { NeedsYouList } from "./NeedsYouList";
import { ByProblemMatrix, type ByProblem } from "./ByProblem";
import { PostDrawer } from "./PostDrawer";
import { ThreadsView } from "./ThreadsView";
import { WriteWithAI } from "./WriteWithAI";

export type ContentTab = "overview" | "threads" | "calendar" | "assets" | "analytics";

export function ContentView({
  tab, byProblem, needs, posts, assets, topics, threads, analytics, openPostId, openThreadId,
}: {
  tab: ContentTab; byProblem: ByProblem | null; cards?: PlatformCard[]; needs: NeedsYou | null; posts: HubPost[]; assets: Asset[]; topics: Topic[]; threads: Thread[];
  analytics: Analytics | null; openPostId: string | null; openThreadId: string | null;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<HubPost | null>(() => posts.find((p) => p.id === openPostId) ?? null);
  const [creating, setCreating] = useState(false);
  const [writing, setWriting] = useState(false);

  // A post linked from elsewhere (Today, Needs you) that isn't in the loaded list.
  useEffect(() => {
    if (!openPostId || selected) return;
    wg<HubPost>(`posts/${openPostId}`).then(setSelected).catch(() => undefined);
  }, [openPostId, selected]);

  const refresh = () => router.refresh();
  const closePost = () => {
    setSelected(null);
    setCreating(false);
    refresh();
  };
  const openPost = (id: string) => wg<HubPost>(`posts/${id}`).then(setSelected).catch(() => undefined);
  const threadsToReview = topics.reduce((n, t) => n + t.threads_to_review, 0);

  return (
    <div>
      <PageHeader
        title="Content"
        sub="Content is written per problem: the blog and GitHub use case first, then a post on each channel pointing to them. Open a channel in the menu for its board."
        actions={
          <>
            <Button onClick={() => setWriting(true)} icon={<Sparkles className="size-3.5" />}>
              Write with AI
            </Button>
            <Button variant="primary" onClick={() => setCreating(true)} icon={<Plus className="size-4" />}>
              New post
            </Button>
          </>
        }
      />
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <LinkTabs
          value={tab}
          items={[
            { key: "overview", label: "Overview", href: "/content" },
            { key: "threads", label: "Threads", href: "/content?tab=threads", count: threadsToReview || undefined },
            { key: "calendar", label: "Calendar", href: "/content?tab=calendar" },
            { key: "assets", label: "Assets", href: "/content?tab=assets" },
            { key: "analytics", label: "Analytics", href: "/content?tab=analytics" },
          ]}
        />
        <Link href="/problems" className="mb-2 inline-flex items-center gap-1 text-[12.5px] font-[600] text-fg-2 hover:text-fg">
          Problems <ArrowUpRight className="size-3.5" aria-hidden />
        </Link>
      </div>

      {tab === "overview" && (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <ByProblemMatrix data={byProblem} />
          <NeedsYouList needs={needs} onOpenPost={openPost} />
        </div>
      )}
      {tab === "threads" && <ThreadsView threads={threads} topics={topics} openThreadId={openThreadId} />}
      {tab === "calendar" && <CalendarView posts={posts} onOpen={(p) => setSelected(p as HubPost)} />}
      {tab === "assets" && <AssetsTable assets={assets} />}
      {tab === "analytics" && analytics && <AnalyticsView data={analytics} />}

      {(selected || creating) && <PostDrawer key={selected?.id ?? "new"} post={selected} assets={assets} onClose={closePost} onSaved={refresh} />}
      <WriteWithAI
        key={writing ? "open" : "closed"}
        open={writing}
        topics={topics}
        assets={assets}
        onClose={() => setWriting(false)}
        onCreated={(p) => {
          setWriting(false);
          setSelected(p);
          refresh();
        }}
      />
    </div>
  );
}
