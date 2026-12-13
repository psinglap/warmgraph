"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowRight, CalendarDays, ExternalLink, Hourglass, Sparkles } from "lucide-react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, FilterChip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import type { Attendee, EventRow } from "./types";

function fit(score: number | null): { label: string; tone: Tone } {
  if (score == null) return { label: "Not scored", tone: "outline" };
  if (score >= 8) return { label: `Strong fit · ${score}/10`, tone: "ok" };
  if (score >= 5) return { label: `Possible fit · ${score}/10`, tone: "lift" };
  return { label: `Weak fit · ${score}/10`, tone: "outline" };
}

export function EventsTab({ events, attendees }: { events: EventRow[]; attendees: Attendee[] }) {
  const router = useRouter();
  const toast = useToast();
  const [eventId, setEventId] = useState("");
  const [judging, setJudging] = useState(false);
  const [note, setNote] = useState<NoticeError | null>(null);
  const queued = attendees.filter((a) => a.status === "queued").length;

  const shown = useMemo(
    () =>
      attendees
        .filter((a) => !eventId || a.event_id === eventId)
        .sort((a, b) => (b.icp_score ?? -1) - (a.icp_score ?? -1)),
    [attendees, eventId],
  );

  const judge = async () => {
    setJudging(true);
    setNote(null);
    try {
      const r = await wg<{ judged?: number; note?: string }>("events/judge", { method: "POST" });
      if (r.note) setNote({ message: "No AI model is connected, so attendees are waiting to be judged. Add a model key to score them.", noModel: true });
      else toast(r.judged ? `Scored ${r.judged} attendees` : "Nothing waiting to be scored");
      router.refresh();
    } catch (e) {
      setNote(toNotice(e));
    } finally {
      setJudging(false);
    }
  };

  if (!events.length && !attendees.length) {
    return (
      <Card className="mt-5">
        <EmptyState
          icon={<CalendarDays className="size-4" />}
          title="No events yet"
          action={
            <ButtonLink href="/settings?tab=browser" variant="secondary">
              Set up the browser extension
            </ButtonLink>
          }
        >
          Pair the Warmgraph browser extension with Luma, and the people at events you attend show up here, scored for fit.
        </EmptyState>
      </Card>
    );
  }

  return (
    <div className="mt-5 grid gap-5 lg:grid-cols-[280px_1fr]">
      <Card className="h-fit">
        <CardHeader eyebrow="Events" title={`${events.length} event${events.length === 1 ? "" : "s"}`} />
        <ul className="px-2 pb-2">
          {events.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => setEventId(eventId === e.id ? "" : e.id)}
                aria-pressed={eventId === e.id}
                className={`w-full rounded-[10px] px-3 py-2 text-left hover:bg-surface-2 ${eventId === e.id ? "bg-surface-2" : ""}`}
              >
                <div className="truncate text-[13px] font-[600] text-fg">{e.name}</div>
                <div className="text-[12px] text-fg-3">
                  {[fmtDate(e.starts_at), e.is_virtual ? "Online" : e.city].filter(Boolean).join(" · ")}
                </div>
                <div className="mt-0.5 text-[12px] text-fg-2">
                  <span className="num">{e.attendees}</span> attendees · <span className="num">{e.good_fits}</span> scored
                </div>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={!eventId} onClick={() => setEventId("")} count={attendees.length}>
            All events
          </FilterChip>
          {eventId && (
            <FilterChip active onClick={() => setEventId("")}>
              {events.find((e) => e.id === eventId)?.name ?? "Event"}
            </FilterChip>
          )}
          {queued > 0 && (
            <Button size="sm" className="ml-auto" onClick={judge} loading={judging} icon={<Sparkles className="size-3.5" />}>
              Score {queued} waiting
            </Button>
          )}
        </div>
        <ApiNotice error={note} />
        {shown.length === 0 ? (
          <Card>
            <EmptyState title="No attendees to follow up yet">Once the guest list is read, people appear here sorted by how well they fit.</EmptyState>
          </Card>
        ) : (
          shown.map((a) => <AttendeeItem key={`${a.event_id}-${a.person_id}`} a={a} />)
        )}
      </div>
    </div>
  );
}

function AttendeeItem({ a }: { a: Attendee }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [company, setCompany] = useState("");
  const [domain, setDomain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [accountId, setAccountId] = useState(a.account_id);
  const f = fit(a.icp_score);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await wg<{ account_id: string }>(`events/attendees/${a.person_id}/account`, { body: { company: company.trim(), domain: domain.trim() || null } });
      setAccountId(r.account_id);
      setOpen(false);
      toast(`${a.full_name} added to ${company.trim()}`, { label: "Open account", onClick: () => router.push(`/accounts/${r.account_id}`) });
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-[650] text-fg">{a.full_name}</span>
            {a.status === "queued" ? (
              <Chip tone="outline">
                <span className="inline-flex items-center gap-1">
                  <Hourglass className="size-3" aria-hidden /> Waiting to be judged
                </span>
              </Chip>
            ) : (
              <Chip tone={f.tone}>{f.label}</Chip>
            )}
          </div>
          {a.title && <div className="text-[12.5px] text-fg-2">{a.title}</div>}
          <div className="mt-0.5 text-[12px] text-fg-3">
            {a.event}
            {a.starts_at && ` · ${fmtDate(a.starts_at)}`}
          </div>
          {a.icp_reason && <p className="mt-2 text-[13px] text-fg-2">{a.icp_reason}</p>}
          {!a.icp_reason && a.bio && <p className="mt-2 line-clamp-2 text-[13px] text-fg-2">{a.bio}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {a.linkedin_url && (
            <a href={a.linkedin_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[12.5px] font-[600] text-fg-2 hover:text-fg">
              LinkedIn <ExternalLink className="size-3" aria-hidden />
            </a>
          )}
          {accountId ? (
            <ButtonLink href={`/accounts/${accountId}`} size="sm" icon={<ArrowRight className="size-3.5" />}>
              {a.account_name ?? "Open account"}
            </ButtonLink>
          ) : (
            !open && (
              <Button size="sm" variant="primary" onClick={() => setOpen(true)}>
                Add to accounts
              </Button>
            )
          )}
        </div>
      </div>
      {open && !accountId && (
        <form onSubmit={add} className="mt-3 grid gap-2 border-t border-line pt-3 sm:grid-cols-[1fr_1fr_auto_auto]">
          <Input autoFocus aria-label="Company" placeholder="Company" value={company} onChange={(e) => setCompany(e.target.value)} />
          <Input aria-label="Domain" placeholder="company.com (optional)" value={domain} onChange={(e) => setDomain(e.target.value)} />
          <Button type="submit" variant="primary" loading={busy} disabled={!company.trim()}>
            Add
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          {error && <ApiNotice error={error} className="sm:col-span-4" />}
        </form>
      )}
      {accountId && !a.account_id && (
        <p className="mt-2 text-[12px] text-fg-3">
          Added. <Link href={`/accounts/${accountId}`} className="underline underline-offset-2">Write the follow-up</Link> from the account page.
        </p>
      )}
    </Card>
  );
}
