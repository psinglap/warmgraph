"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Copy, PenLine, Send, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { copyAndOpen, toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { CHANNEL_LABELS, channelLabel } from "@/lib/platforms";
import type { AccountDetail, Composed, MessageChannel } from "@/lib/types";

type Draft = Composed & { original: { subject: string; body: string } };

export function Composer({ account: a }: { account: AccountDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [personId, setPersonId] = useState("");
  const [channel, setChannel] = useState("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const [copied, setCopied] = useState(false);

  const openDrafts = a.messages.filter((m) => m.purpose === "outreach" && (m.status === "draft" || m.status === "approved") && m.id !== draft?.id);

  const recommend = async () => {
    setBusy("compose");
    setError(null);
    try {
      const r = await wg<Composed>(`accounts/${a.id}/compose`, { body: { person_id: personId || null, channel: channel || null } });
      setDraft({ ...r, subject: r.subject ?? "", original: { subject: r.subject ?? "", body: r.body } });
      setCopied(false);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const load = (m: AccountDetail["messages"][number]) => {
    setDraft({
      id: m.id,
      channel: m.channel,
      reason: m.recommended_reason ?? "",
      person_id: m.person_id,
      subject: m.subject ?? "",
      body: m.body,
      signal_ids_used: [],
      original: { subject: m.subject ?? "", body: m.body },
    });
    setCopied(false);
    setError(null);
  };

  const persist = async (d: Draft) => {
    if (d.body !== d.original.body || d.subject !== d.original.subject) {
      await wg(`messages/${d.id}`, { method: "PATCH", body: { body: d.body, subject: d.subject || null } });
      setDraft({ ...d, original: { subject: d.subject, body: d.body } });
    }
  };

  const send = async (draftOnly: boolean) => {
    if (!draft) return;
    setBusy(draftOnly ? "gmail-draft" : "send");
    setError(null);
    try {
      await persist(draft);
      await wg(`messages/${draft.id}/send`, { body: { draft_only: draftOnly } });
      toast(draftOnly ? "Saved as a draft in Gmail" : "Email sent");
      if (!draftOnly) setDraft(null);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const person = a.people.find((p) => p.id === draft?.person_id);
  const usedSignals = a.signals.filter((s) => draft?.signal_ids_used.includes(s.id));
  const openUrl = draft?.channel.startsWith("linkedin") ? person?.linkedin_url ?? null : usedSignals[0]?.link ?? person?.linkedin_url ?? null;

  const copyOpen = async () => {
    if (!draft) return;
    try {
      await persist(draft);
    } catch {
      /* copying still works even if saving the edit failed */
    }
    await copyAndOpen(draft.body, openUrl);
    setCopied(true);
    toast(openUrl ? "Copied. Paste it, then mark it sent." : "Copied to your clipboard");
  };

  const markSent = async () => {
    if (!draft) return;
    setBusy("mark");
    setError(null);
    try {
      await persist(draft);
      await wg(`messages/${draft.id}/mark-sent`, { method: "POST" });
      toast("Marked as sent");
      setDraft(null);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const isEmail = draft?.channel === "email";

  return (
    <Card>
      <CardHeader eyebrow="Reach out" title="Write to them" hint="Warmgraph picks the channel and writes from this account's own signals." />
      <div className="space-y-3 px-5 pb-5">
        {!draft && (
          <>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="cmp-person" className="mb-1 block text-[12px] font-[600] text-fg-2">
                  Person
                </label>
                <Select id="cmp-person" value={personId} onChange={(e) => setPersonId(e.target.value)}>
                  <option value="">Let Warmgraph pick</option>
                  {a.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label htmlFor="cmp-channel" className="mb-1 block text-[12px] font-[600] text-fg-2">
                  Channel
                </label>
                <Select id="cmp-channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
                  <option value="">Recommend one</option>
                  {(Object.keys(CHANNEL_LABELS) as MessageChannel[]).map((c) => (
                    <option key={c} value={c}>
                      {CHANNEL_LABELS[c]}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            <Button variant="primary" className="w-full" onClick={recommend} loading={busy === "compose"} icon={<Sparkles className="size-4" />}>
              Recommend &amp; write
            </Button>
          </>
        )}

        {draft && (
          <>
            <div className="rounded-[10px] bg-surface-2 px-3 py-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <Chip tone="lift">{channelLabel(draft.channel)}</Chip>
                {person && <span className="text-[12.5px] text-fg-2">to {person.full_name}</span>}
              </div>
              {draft.reason && <p className="mt-1.5 text-[12.5px] text-fg-2">{draft.reason}</p>}
            </div>
            {isEmail && (
              <div>
                <label htmlFor="cmp-subject" className="mb-1 block text-[12px] font-[600] text-fg-2">
                  Subject
                </label>
                <Input id="cmp-subject" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} />
              </div>
            )}
            <div>
              <label htmlFor="cmp-body" className="mb-1 block text-[12px] font-[600] text-fg-2">
                Message
              </label>
              <Textarea id="cmp-body" rows={9} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} />
            </div>
            {usedSignals.length > 0 && (
              <div>
                <div className="eyebrow mb-1.5">Facts used</div>
                <ul className="space-y-1">
                  {usedSignals.map((s) => (
                    <li key={s.id} className="flex items-start gap-2 text-[12.5px] text-fg-2">
                      <PlatformDot platform={s.platform} className="mt-1" />
                      {s.link ? (
                        <a href={s.link} target="_blank" rel="noopener noreferrer" className="line-clamp-1 hover:text-fg">
                          {s.title}
                        </a>
                      ) : (
                        <span className="line-clamp-1">{s.title}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <ApiNotice error={error} />
            {isEmail ? (
              <div className="flex flex-wrap gap-2">
                <Button variant="primary" onClick={() => send(false)} loading={busy === "send"} icon={<Send className="size-3.5" />}>
                  Send via Gmail
                </Button>
                <Button onClick={() => send(true)} loading={busy === "gmail-draft"}>
                  Save as Gmail draft
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button variant={copied ? "secondary" : "primary"} onClick={copyOpen} icon={<Copy className="size-3.5" />}>
                  {openUrl ? "Copy & open" : "Copy"}
                </Button>
                <Button variant={copied ? "primary" : "secondary"} onClick={markSent} loading={busy === "mark"} icon={<Check className="size-3.5" />}>
                  Mark sent
                </Button>
              </div>
            )}
            <button type="button" onClick={() => setDraft(null)} className="text-[12px] font-[600] text-fg-3 hover:text-fg-2">
              Start over
            </button>
          </>
        )}
        {!draft && <ApiNotice error={error} />}

        {openDrafts.length > 0 && (
          <div className="border-t border-line pt-3">
            <div className="eyebrow mb-1.5">Drafts waiting</div>
            <ul className="space-y-1">
              {openDrafts.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => load(m)} className="flex w-full items-start gap-2 rounded-[10px] px-2 py-1.5 text-left hover:bg-surface-2">
                    <PenLine className="mt-0.5 size-3.5 shrink-0 text-fg-3" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] text-fg">{m.subject || m.body.slice(0, 80)}</span>
                      <span className="text-[11.5px] text-fg-3">
                        {channelLabel(m.channel)} · {timeAgo(m.created_at)}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Card>
  );
}
