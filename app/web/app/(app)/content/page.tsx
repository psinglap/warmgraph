import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ContentView, type ContentTab } from "@/components/content/ContentView";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { Analytics, Asset } from "@/lib/types";
import type { ByProblem } from "@/components/content/ByProblem";
import type { HubPost, NeedsYou, Thread, Topic } from "@/lib/types-content";

export const metadata: Metadata = { title: "Content" };

const TABS: ContentTab[] = ["overview", "threads", "calendar", "assets", "analytics"];
const none = Promise.resolve({ data: null, error: null });

export default async function ContentPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; post?: string; platform?: string; topic?: string; thread?: string }>;
}) {
  const sp = await searchParams;
  // Older links: one channel lives at /content/<channel>; problems & use cases moved to /problems.
  if (sp.platform) redirect(`/content/${encodeURIComponent(sp.platform)}${sp.post ? `?post=${encodeURIComponent(sp.post)}` : ""}`);
  if (sp.tab === "topics") redirect(sp.topic ? `/problems?topic=${encodeURIComponent(sp.topic)}` : "/problems");
  const tab = (TABS.includes(sp.tab as ContentTab) ? sp.tab : "overview") as ContentTab;

  const [byProblem, needs, posts, assets, topics, threads, analytics] = await Promise.all([
    tab === "overview" ? apiSafe<ByProblem>("/v1/hub/by-problem") : none,
    tab === "overview" ? apiSafe<NeedsYou>("/v1/hub/needs-you") : none,
    tab === "calendar" ? apiSafe<HubPost[]>("/v1/posts") : none,
    apiSafe<Asset[]>("/v1/assets"),
    apiSafe<Topic[]>("/v1/hub/topics"),
    tab === "threads" ? apiSafe<Thread[]>("/v1/hub/threads") : none,
    tab === "analytics" ? apiSafe<Analytics>("/v1/analytics?days=30") : none,
  ]);
  const error = byProblem.error ?? needs.error ?? posts.error ?? assets.error ?? topics.error ?? threads.error ?? analytics.error;
  return (
    <>
      {error && <Notice tone="warn" className="mb-4">{error}</Notice>}
      <ContentView
        tab={tab}
        byProblem={byProblem.data as ByProblem | null}
        needs={needs.data as NeedsYou | null}
        posts={(posts.data as HubPost[] | null) ?? []}
        assets={assets.data ?? []}
        topics={topics.data ?? []}
        threads={(threads.data as Thread[] | null) ?? []}
        analytics={analytics.data as Analytics | null}
        openPostId={sp.post ?? null}
        openThreadId={sp.thread ?? null}
      />
    </>
  );
}
