"use client";

import { useState } from "react";
import { FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { cn } from "@/lib/cn";
import { platformColor } from "@/lib/platforms";
import type { PostStatus } from "@/lib/types";
import type { CardKey, HubPost } from "@/lib/types-content";
import { PostCard } from "./PostCard";
import { CARD_LABEL } from "./util";

const COLUMNS: { key: PostStatus; label: string; hint: string }[] = [
  { key: "idea", label: "Ideas", hint: "" },
  { key: "draft", label: "Draft", hint: "Being written" },
  { key: "in_review", label: "In review", hint: "Needs an approval" },
  { key: "changes_needed", label: "Changes needed", hint: "Back to the writer" },
  { key: "ready", label: "Ready to go live", hint: "Approved, pick a time" },
  { key: "scheduled", label: "Scheduled", hint: "Goes out on its own" },
  { key: "published", label: "Published", hint: "Live" },
  { key: "failed", label: "Failed", hint: "Didn't go out" },
];

const LIMIT = 8;
const DOT_PLATFORM: Record<string, string> = { blog: "web", docs: "web", devto: "devto" };

export function Board({ posts, onOpen, filterable }: { posts: HubPost[]; onOpen: (p: HubPost) => void; filterable?: boolean }) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [card, setCard] = useState<string>("");
  const cardsPresent = Array.from(new Set(posts.map((p) => p.card)));
  const shownPosts = card ? posts.filter((p) => p.card === card) : posts;
  const by = (s: PostStatus) => shownPosts.filter((p) => p.status === s);
  const cols = COLUMNS.filter((c) => (c.key === "idea" || c.key === "failed" ? by(c.key).length > 0 : true));

  if (posts.length === 0) {
    return <EmptyState title="No posts yet">Start a post with “New post”, or let Warmgraph draft one from a problem or use case with “Write with AI”.</EmptyState>;
  }

  return (
    <div className="space-y-3">
      {filterable && cardsPresent.length > 1 && (
        <div className="flex flex-wrap gap-1.5" aria-label="Filter by channel">
          <FilterChip active={!card} onClick={() => setCard("")} count={posts.length}>
            All channels
          </FilterChip>
          {cardsPresent.map((k) => (
            <FilterChip key={k} active={card === k} onClick={() => setCard(card === k ? "" : k)} count={posts.filter((p) => p.card === k).length} dot={platformColor(DOT_PLATFORM[k] ?? k)}>
              {CARD_LABEL[k as CardKey] ?? k}
            </FilterChip>
          ))}
        </div>
      )}
      <div className="-mx-4 overflow-x-auto px-4 pb-4 scroll-thin sm:mx-0 sm:px-0">
        <div className="flex gap-3" style={{ minWidth: cols.length * 248 }}>
          {cols.map((c) => {
            const items = by(c.key);
            const shown = expanded[c.key] ? items : items.slice(0, LIMIT);
            return (
              <section key={c.key} aria-label={c.label} className="flex w-[248px] shrink-0 flex-col rounded-[14px] bg-surface-2 p-2">
                <header className="flex items-baseline justify-between px-1.5 pb-2 pt-1">
                  <h2 className={cn("text-[12.5px] font-[650]", c.key === "failed" ? "text-crit" : "text-fg")}>{c.label}</h2>
                  <span className="num text-[11.5px] text-fg-3">{items.length}</span>
                </header>
                <div className="space-y-2">
                  {shown.map((p) => (
                    <PostCard key={p.id} post={p} onOpen={() => onOpen(p)} />
                  ))}
                  {items.length === 0 && <p className="px-1.5 py-4 text-center text-[12px] text-fg-3">{c.hint ? `Nothing here. ${c.hint}.` : "Nothing here."}</p>}
                  {items.length > LIMIT && (
                    <button
                      type="button"
                      onClick={() => setExpanded({ ...expanded, [c.key]: !expanded[c.key] })}
                      className="w-full rounded-[10px] py-1.5 text-[12px] font-[600] text-fg-3 hover:bg-surface-3 hover:text-fg-2"
                    >
                      {expanded[c.key] ? "Show fewer" : `Show all ${items.length}`}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
