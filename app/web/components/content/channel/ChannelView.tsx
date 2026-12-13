"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarClock, CheckCircle2, ChevronDown, ExternalLink, Lock, Send } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { wg } from "@/lib/client";
import { fmtDate, fmtDateTime } from "@/lib/format";
import type { Asset } from "@/lib/types";
import type { CardKey, ChannelDashboard, ChannelTopic, HubPost, Topic } from "@/lib/types-content";
import { Board } from "../Board";
import { PostDrawer } from "../PostDrawer";
import { CARD_PLATFORM, gateLabel, stageLabel } from "../util";
import { WriteWithAI } from "../WriteWithAI";
import { ChannelHeader } from "./ChannelHeader";
import { ChannelStats } from "./ChannelStats";

const LINK_OF: Partial<Record<CardKey, { field: "blog" | "doc" | "code"; title: string; hint: string }>> = {
  blog: { field: "blog", title: "Website pieces", hint: "Blog posts for each problem and use case. Posts elsewhere wait until these are live." },
  docs: { field: "doc", title: "Docs pages", hint: "Docs for each problem and use case. Posts that link here wait until they're live." },
  github: { field: "code", title: "Code & use-case repos", hint: "The repo behind each use case. Posts that link here wait until it's public." },
};

export function ChannelView({ dash, topics, assets, openPostId }: { dash: ChannelDashboard; topics: Topic[]; assets: Asset[]; openPostId: string | null }) {
  const router = useRouter();
  const card = dash.card.card;
  const [selected, setSelected] = useState<HubPost | null>(() => dash.posts.find((p) => p.id === openPostId) ?? null);
  const [creating, setCreating] = useState(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    if (!openPostId || selected) return;
    wg<HubPost>(`posts/${openPostId}`).then(setSelected).catch(() => undefined);
  }, [openPostId, selected]);

  const refresh = () => router.refresh();
  const close = () => {
    setSelected(null);
    setCreating(false);
    refresh();
  };
  const open = (p: HubPost) => setSelected(p);
  const nextDue = dash.posts
    .filter((p) => p.status !== "published" && p.status !== "failed" && (p.publish_at || p.due_date))
    .sort((a, b) => String(a.publish_at ?? a.due_date).localeCompare(String(b.publish_at ?? b.due_date)))[0];

  return (
    <div>
      <ChannelHeader dash={dash} onNew={() => setCreating(true)} onWrite={() => setWriting(true)} />
      <div className="mb-3 mt-2 flex items-baseline justify-between">
        <h2 className="text-[15px] font-[650] text-fg">Board</h2>
        <span className="text-[12px] text-fg-3">
          {dash.posts.length} posts{dash.waiting.length > 0 && ` · ${dash.waiting.length} waiting on a link`}
        </span>
      </div>
      <Board posts={dash.posts} onOpen={open} />

      <details className="group mt-6">
        <summary className="flex cursor-pointer list-none items-center gap-2 text-[13px] font-[650] text-fg-2 hover:text-fg [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
          Numbers, up next and links
        </summary>
        <div className="mt-3">
          <ChannelStats card={dash.card} series={dash.series} />

          <div className="mt-4 grid gap-3 lg:grid-cols-2">
            <Card>
              <CardHeader eyebrow="Up next" title={nextDue ? nextDue.title || "Untitled post" : "Nothing due"} hint={nextDue ? undefined : "Give a post a due date or a publish time and it shows here."}
                action={nextDue && (
                  <button type="button" onClick={() => open(nextDue)} className="text-[12.5px] font-[600] text-fg-2 hover:text-fg">
                    Open
                  </button>
                )}
              />
              {nextDue && (
                <p className="-mt-1 flex items-center gap-1.5 px-5 pb-4 text-[12.5px] text-fg-2">
                  <CalendarClock className="size-3.5" aria-hidden />
                  {nextDue.publish_at ? `Goes out ${fmtDateTime(nextDue.publish_at)}` : `Due ${fmtDate(nextDue.due_date)}`}
                  <span className="text-fg-3">· {nextDue.status.replace("_", " ")}</span>
                </p>
              )}
              <div className="border-t border-line">
                <div className="flex items-baseline justify-between px-5 pb-1 pt-3">
                  <h3 className="text-[13px] font-[650] text-fg">Waiting on a link</h3>
                  <span className="num text-[12px] text-fg-3">{dash.waiting.length}</span>
                </div>
                {dash.waiting.length === 0 ? (
                  <p className="flex items-center gap-1.5 px-5 pb-4 text-[12.5px] text-fg-3">
                    <CheckCircle2 className="size-3.5 text-ok" aria-hidden /> Every post here is clear to go live.
                  </p>
                ) : (
                  <ul className="px-2 pb-2">
                    {dash.waiting.slice(0, 6).map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => open(p)} className="flex w-full items-start gap-2 rounded-[10px] px-3 py-2 text-left hover:bg-surface-2">
                          <Lock className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-[600] text-fg">{p.title || "Untitled post"}</span>
                            <span className="block truncate text-[11.5px] text-fg-3">{gateLabel(p)}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Card>
            <PlatformPanel card={card} dash={dash} onOpen={open} />
          </div>

        </div>
      </details>

      {(selected || creating) && (
        <PostDrawer key={selected?.id ?? "new"} post={selected} initial={creating ? CARD_PLATFORM[card] : undefined} assets={assets} onClose={close} onSaved={refresh} />
      )}
      <WriteWithAI
        key={writing ? "open" : "closed"}
        open={writing}
        platform={CARD_PLATFORM[card].platform}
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

/** The part of a channel page that only makes sense for that channel. */
function PlatformPanel({ card, dash, onOpen }: { card: CardKey; dash: ChannelDashboard; onOpen: (p: HubPost) => void }) {
  const link = LINK_OF[card];
  if (link) return <TopicLinks topics={dash.topics} field={link.field} title={link.title} hint={link.hint} />;

  if (card === "hacker_news" || card === "stack_overflow") {
    const ready = dash.posts.filter((p) => p.post_now_url && !["published", "failed", "draft", "idea"].includes(p.status));
    return (
      <Card>
        <CardHeader eyebrow="One click" title="Post now" hint={card === "hacker_news" ? "Opens Hacker News' submit form with the title and link filled in. You press submit." : "Opens the question to answer. Paste the approved answer and post it."} />
        {ready.length === 0 ? (
          <p className="px-5 pb-4 text-[12.5px] text-fg-3">Nothing approved yet. Approved posts with their link get a “Post now” button here.</p>
        ) : (
          <ul className="px-2 pb-2">
            {ready.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-[10px] px-3 py-2 hover:bg-surface-2">
                <button type="button" onClick={() => onOpen(p)} className="min-w-0 flex-1 truncate text-left text-[13px] font-[600] text-fg">
                  {p.title || "Untitled post"}
                </button>
                {p.is_clear ? (
                  <a href={p.post_now_url ?? "#"} target="_blank" rel="noopener noreferrer" className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[9px] bg-main px-2.5 text-[12px] font-[650] text-on-main hover:bg-main-hover">
                    <Send className="size-3" aria-hidden /> Post now
                  </a>
                ) : (
                  <Chip tone="warn">Waiting on link</Chip>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (card === "reddit") {
    const by = new Map<string, HubPost[]>();
    for (const p of dash.posts.filter((x) => x.status !== "failed")) {
      const k = (p.target ?? "").replace(/^\/?r\//, "").trim() || "";
      by.set(k, [...(by.get(k) ?? []), p]);
    }
    const subs = [...by.entries()].sort((a, b) => (a[0] ? 0 : 1) - (b[0] ? 0 : 1) || b[1].length - a[1].length);
    return (
      <Card>
        <CardHeader eyebrow="Where it goes" title="Target subreddits" hint="Each Reddit post names its subreddit. “Post now” opens that subreddit's submit form." />
        {subs.length === 0 ? (
          <p className="px-5 pb-4 text-[12.5px] text-fg-3">No Reddit posts yet.</p>
        ) : (
          <ul className="px-2 pb-2">
            {subs.map(([sub, posts]) => (
              <li key={sub || "none"} className="rounded-[10px] px-3 py-2">
                <div className="flex items-baseline justify-between">
                  {sub ? (
                    <a href={`https://www.reddit.com/r/${sub}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[13px] font-[650] text-fg hover:underline">
                      r/{sub} <ExternalLink className="size-3 text-fg-3" aria-hidden />
                    </a>
                  ) : (
                    <span className="text-[13px] font-[650] text-warn">No subreddit set</span>
                  )}
                  <span className="num text-[12px] text-fg-3">{posts.length}</span>
                </div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {posts.slice(0, 4).map((p) => (
                    <button key={p.id} type="button" onClick={() => onOpen(p)} className="max-w-full truncate rounded-full bg-surface-2 px-2 py-0.5 text-[11.5px] text-fg-2 hover:text-fg">
                      {p.title || "Untitled"}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  const live = dash.posts.filter((p) => p.status === "published").slice(0, 5);
  return (
    <Card>
      <CardHeader eyebrow="Recently live" title={live.length ? `${dash.card.published} published` : "Nothing live yet"} />
      {live.length === 0 ? (
        <p className="px-5 pb-4 text-[12.5px] text-fg-3">Published posts and their numbers show here.</p>
      ) : (
        <ul className="px-2 pb-2">
          {live.map((p) => (
            <li key={p.id} className="flex items-center gap-2 rounded-[10px] px-3 py-2 hover:bg-surface-2">
              <button type="button" onClick={() => onOpen(p)} className="min-w-0 flex-1 truncate text-left text-[13px] font-[600] text-fg">
                {p.title || "Untitled post"}
              </button>
              <span className="shrink-0 text-[11.5px] text-fg-3">{fmtDate(p.published_at)}</span>
              {p.live_url && (
                <a href={p.live_url} target="_blank" rel="noopener noreferrer" aria-label="Open the live post" className="shrink-0 text-fg-3 hover:text-fg">
                  <ExternalLink className="size-3.5" />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function TopicLinks({ topics, field, title, hint }: { topics: ChannelTopic[]; field: "blog" | "doc" | "code"; title: string; hint: string }) {
  const withLink = topics.filter((t) => t[`${field}_url`]);
  const without = topics.length - withLink.length;
  return (
    <Card>
      <CardHeader eyebrow="Problems" title={title} hint={hint} action={<Link href="/problems" className="text-[12.5px] font-[600] text-fg-2 hover:text-fg">All</Link>} />
      {topics.length === 0 ? (
        <p className="px-5 pb-4 text-[12.5px] text-fg-3">
          No pieces yet. Add the {field === "code" ? "repo" : field} link on a problem in <Link href="/problems" className="underline underline-offset-2">Problems</Link>.
        </p>
      ) : (
        <ul className="px-2 pb-2">
          {withLink.slice(0, 8).map((t) => {
            const url = t[`${field}_url`] as string;
            const live = t[`${field}_live`];
            return (
              <li key={t.id} className="flex items-center gap-2 rounded-[10px] px-3 py-2 hover:bg-surface-2">
                <div className="min-w-0 flex-1">
                  <Link href={`/problems?topic=${t.id}`} className="block truncate text-[13px] font-[600] text-fg hover:underline">
                    {t.title}
                  </Link>
                  <a href={url} target="_blank" rel="noopener noreferrer" className="block truncate text-[11.5px] text-fg-3 hover:text-fg-2">
                    {url.replace(/^https?:\/\//, "")}
                  </a>
                </div>
                <Chip tone={live ? "ok" : "warn"}>{live ? "Live" : stageLabel(t.stage)}</Chip>
              </li>
            );
          })}
          {without > 0 && <li className="px-3 py-1.5 text-[12px] text-fg-3">{without} more with posts here but no {field === "code" ? "repo" : field} link yet</li>}
        </ul>
      )}
    </Card>
  );
}
