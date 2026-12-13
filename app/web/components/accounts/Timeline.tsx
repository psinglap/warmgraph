"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRightLeft, CalendarCheck, ExternalLink, Heart, Mail, MailOpen, MessageCircle, Radio, StickyNote, UserPlus, Users, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDateTime, timeAgo } from "@/lib/format";
import type { Activity } from "@/lib/types";

const ICONS: Record<string, { icon: LucideIcon; label: string }> = {
  email_in: { icon: MailOpen, label: "Email received" },
  email_out: { icon: Mail, label: "Email sent" },
  linkedin_note: { icon: UserPlus, label: "LinkedIn note" },
  public_reply: { icon: MessageCircle, label: "Public reply" },
  event_attended: { icon: CalendarCheck, label: "Event" },
  meeting: { icon: Users, label: "Meeting" },
  note: { icon: StickyNote, label: "Note" },
  signal: { icon: Radio, label: "Signal" },
  post_engaged: { icon: Heart, label: "Engaged with a post" },
  stage_change: { icon: ArrowRightLeft, label: "Stage change" },
};

export function Timeline({ accountId, items }: { accountId: string; items: Activity[] }) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const addNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await wg(`accounts/${accountId}`, { method: "PATCH", body: { note: note.trim() } });
      setNote("");
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader eyebrow="Timeline" title="Everything that happened" />
      <form onSubmit={addNote} className="mx-5 mb-4 space-y-2">
        <label htmlFor="note" className="sr-only">
          Add a note
        </label>
        <Textarea id="note" rows={2} className="min-h-0" placeholder="Add a note: a call, a hallway chat, anything worth remembering" value={note} onChange={(e) => setNote(e.target.value)} />
        {note.trim() && (
          <div className="flex justify-end">
            <Button type="submit" size="sm" loading={busy}>
              Save note
            </Button>
          </div>
        )}
        <ApiNotice error={error} />
      </form>
      {items.length === 0 ? (
        <EmptyState className="py-6" title="Nothing yet">Emails, replies, events and notes for this account will collect here.</EmptyState>
      ) : (
        <ol className="relative mx-5 mb-5 space-y-4 border-l border-line pl-5">
          {items.map((t) => {
            const meta = ICONS[t.type] ?? { icon: StickyNote, label: t.type };
            const Icon = meta.icon;
            return (
              <li key={t.id} className="relative">
                <span className="absolute -left-[31px] top-0 flex size-5 items-center justify-center rounded-full border border-line bg-surface text-fg-3">
                  <Icon className="size-3" aria-hidden />
                </span>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="eyebrow">{meta.label}</span>
                  <time dateTime={t.occurred_at} title={fmtDateTime(t.occurred_at)} className="shrink-0 text-[11.5px] text-fg-3">
                    {timeAgo(t.occurred_at)}
                  </time>
                </div>
                <div className="mt-0.5 text-[13px] text-fg">
                  {t.summary}
                  {t.url && (
                    <a href={t.url} target="_blank" rel="noopener noreferrer" className="ml-1.5 inline-flex items-center text-fg-3 hover:text-fg" aria-label="Open link">
                      <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}
