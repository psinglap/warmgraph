"use client";

import Link from "next/link";
import { CheckCircle2, Eye, Lock, MessageSquareText } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardHeader } from "@/components/ui/Card";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { fmtDate } from "@/lib/format";
import type { NeedsYou, NeedsYouPost } from "@/lib/types-content";
import { CARD_LABEL } from "./util";

const SHOW = 5;

/** The content hub's to-do list: posts to review, threads with a draft comment, posts held by the go-live gate. */
export function NeedsYouList({ needs, onOpenPost }: { needs: NeedsYou | null; onOpenPost: (id: string) => void }) {
  const total = needs ? needs.in_review.length + needs.threads.length + needs.waiting.length : 0;
  return (
    <Card className="self-start">
      <CardHeader eyebrow="Needs you" title={total ? `${total} to look at` : "All clear"} hint={total ? undefined : "Nothing to review and nothing held by a link."} />
      {needs && total > 0 && (
        <div className="space-y-1 pb-2">
          <Group icon={<Eye className="size-3.5" aria-hidden />} title="Posts to review" n={needs.in_review.length}>
            {needs.in_review.slice(0, SHOW).map((p) => (
              <PostRow key={p.id} p={p} onOpen={onOpenPost} note={p.status === "changes_needed" ? "Changes asked" : p.due_date ? `Due ${fmtDate(p.due_date)}` : null} />
            ))}
          </Group>
          <Group icon={<MessageSquareText className="size-3.5" aria-hidden />} title="Threads to review" n={needs.threads.length} more={{ href: "/content?tab=threads", label: "All threads" }}>
            {needs.threads.slice(0, SHOW).map((t) => (
              <li key={t.id}>
                <Link href={`/content?tab=threads&thread=${t.id}`} className="flex items-start gap-2 rounded-[10px] px-3 py-1.5 hover:bg-surface-2">
                  <PlatformDot platform={t.platform} className="mt-1" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-[600] text-fg">{t.title}</span>
                    {t.topic_title && <span className="block truncate text-[11.5px] text-fg-3">{t.topic_title}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </Group>
          <Group icon={<Lock className="size-3.5" aria-hidden />} title="Waiting on a link" n={needs.waiting.length}>
            {needs.waiting.slice(0, SHOW).map((p) => (
              <PostRow key={p.id} p={p} onOpen={onOpenPost} note={p.gate.replace(/^⛔\s*/, "")} warn />
            ))}
          </Group>
        </div>
      )}
      {!total && (
        <p className="flex items-center gap-1.5 px-5 pb-4 text-[12.5px] text-fg-3">
          <CheckCircle2 className="size-3.5 text-ok" aria-hidden /> You&apos;re up to date.
        </p>
      )}
    </Card>
  );
}

function Group({ icon, title, n, more, children }: { icon: ReactNode; title: string; n: number; more?: { href: string; label: string }; children: ReactNode }) {
  if (!n) return null;
  return (
    <section className="border-t border-line pt-2 first:border-0 first:pt-0">
      <h3 className="flex items-center gap-1.5 px-5 pb-1 text-[12px] font-[650] text-fg-2">
        {icon} {title} <span className="num font-[500] text-fg-3">{n}</span>
        {more && n > SHOW && (
          <Link href={more.href} className="ml-auto font-[600] text-fg-3 hover:text-fg-2">
            {more.label}
          </Link>
        )}
      </h3>
      <ul className="px-2">{children}</ul>
    </section>
  );
}

function PostRow({ p, onOpen, note, warn }: { p: NeedsYouPost; onOpen: (id: string) => void; note: string | null; warn?: boolean }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(p.id)} className="flex w-full items-start gap-2 rounded-[10px] px-3 py-1.5 text-left hover:bg-surface-2">
        <PlatformDot platform={p.platform} className="mt-1" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-[600] text-fg">{p.title || "Untitled post"}</span>
          <span className={`block truncate text-[11.5px] ${warn ? "text-warn" : "text-fg-3"}`}>
            {CARD_LABEL[p.card] ?? p.card}
            {note ? ` · ${note}` : ""}
          </span>
        </span>
      </button>
    </li>
  );
}
