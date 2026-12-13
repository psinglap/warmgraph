"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, Sparkles, Star } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { copyAndOpen, toNotice, wg, type NoticeError } from "@/lib/client";
import { channelLabel } from "@/lib/platforms";
import { timeAgo } from "@/lib/format";
import type { MarketPerson, PersonDraft } from "@/lib/types-market";
import { channelUrl, Profiles, REL, ROLE } from "./meta";

const CHANNELS = ["linkedin_note", "x_reply", "github_comment", "email"] as const;

/** One person: relationship, first step, contact state, and a drafted first message (drafts only, never sent). */
export function PersonDrawer({ person: p, product, onClose, onChange }: { person: MarketPerson | null; product: string; onClose: () => void; onChange: (p: MarketPerson) => void }) {
  return (
    <Drawer open={!!p} onClose={onClose} title={p?.full_name ?? ""} eyebrow={p ? (p.role_kind ? ROLE[p.role_kind].label : REL[p.person_type].label(product)) : undefined} width={560}>
      {p && <Body key={p.id} p={p} product={product} onChange={onChange} />}
    </Drawer>
  );
}

function Body({ p, onChange }: { p: MarketPerson; product: string; onChange: (p: MarketPerson) => void }) {
  const toast = useToast();
  const [firstStep, setFirstStep] = useState(p.first_step ?? "");
  const [channel, setChannel] = useState("");
  const [draft, setDraft] = useState<PersonDraft | null>(p.draft);
  const [body, setBody] = useState(p.draft?.body ?? "");
  const [subject, setSubject] = useState(p.draft?.subject ?? "");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const patch = (fields: Partial<MarketPerson>, msg: string) =>
    run("patch", async () => {
      await wg(`people/${p.id}`, { method: "PATCH", body: fields });
      onChange({ ...p, ...fields });
      toast(msg);
    });

  const compose = () =>
    run("compose", async () => {
      const d = await wg<PersonDraft>(`market/people/${p.id}/compose`, { body: { channel: channel || null } });
      setDraft(d);
      setBody(d.body);
      setSubject(d.subject ?? "");
      onChange({ ...p, draft: d });
    });

  const saveDraft = async () => {
    if (!draft || (body === draft.body && (subject || null) === (draft.subject || null))) return draft;
    await wg(`messages/${draft.id}`, { method: "PATCH", body: { body, subject: subject || null } });
    const d = { ...draft, body, subject: subject || null };
    setDraft(d);
    onChange({ ...p, draft: d });
    return d;
  };

  const copy = () =>
    run("copy", async () => {
      const d = await saveDraft();
      if (!d) return;
      await copyAndOpen(d.subject ? `${d.subject}\n\n${d.body}` : d.body, channelUrl(p, d.channel));
      toast("Copied. Paste it, adjust, and send it yourself; then mark contacted.");
    });

  const contacted = (on: boolean) =>
    run("contacted", async () => {
      await saveDraft();
      const r = await wg<MarketPerson>(`market/people/${p.id}/contacted`, { body: { contacted: on, channel: on ? draft?.channel ?? null : null } });
      onChange(r);
      toast(on ? `Marked ${p.full_name} as contacted` : "Contact undone");
    });

  return (
    <div className="space-y-5 text-[13px]">
      <ApiNotice error={error} />
      <section className="space-y-2">
        <div className="text-fg">
          {[p.title, p.company_name].filter(Boolean).join(" at ") || "Role not found"}
          {p.team && <span className="text-fg-3"> · {p.team}</span>}
          {p.location && <span className="text-fg-3"> · {p.location}</span>}
        </div>
        {p.bio && <p className="text-[12.5px] text-fg-2">{p.bio}</p>}
        {p.why_them && (
          <p className="text-fg">
            <span className="font-[600]">Why them: </span>
            {p.why_them}
          </p>
        )}
        {p.latest_signal && (
          <a href={p.latest_signal.url} target="_blank" rel="noopener noreferrer" className="block text-[12.5px] text-fg-2 hover:text-fg hover:underline">
            Their signal: {p.latest_signal.title} ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
        {p.opener && (
          <div className="rounded-[10px] bg-surface-2 px-3 py-2 text-[12.5px]">
            <div className="text-[11px] font-[600] text-fg-3">Suggested opener (draft)</div>
            <p className="text-fg">{p.opener}</p>
          </div>
        )}
        {p.target_account_id && (
          <Link href={`/accounts/${p.target_account_id}`} className="inline-block text-[12.5px] font-[600] text-ok hover:underline">
            Target account: {p.target_account}
          </Link>
        )}
        {p.what_they_did && (
          <p className="text-fg-2">
            {p.what_they_did}
            {p.what_they_did_url && (
              <>
                {" "}
                <a href={p.what_they_did_url} target="_blank" rel="noopener noreferrer" className="font-[600] text-fg hover:underline">
                  link ↗
                </a>
              </>
            )}
          </p>
        )}
        <Profiles p={p} />
        <div className="flex flex-wrap gap-1.5 pt-1">
          {p.warm && <Chip tone="ok">Someone on the team knows them</Chip>}
          {p.has_email && <Chip tone="outline">Email on file</Chip>}
          {p.contacted_at && <Chip tone="neutral">Contacted {timeAgo(p.contacted_at)}{p.contacted_by ? ` by ${p.contacted_by}` : ""}</Chip>}
        </div>
      </section>

      <section className="space-y-2 rounded-[12px] border border-line p-3.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 font-[650]">
            <Star className="size-3.5 text-fg-3" aria-hidden /> Contact first
          </span>
          <Toggle checked={p.contact_first} onChange={(v) => patch({ contact_first: v }, v ? "Moved to Contact first" : "Removed from Contact first")} label="Contact first" />
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            patch({ first_step: firstStep }, "First step saved");
          }}
        >
          <Input aria-label="First step" placeholder="First step, e.g. thank them for the PR, then ask about…" value={firstStep} onChange={(e) => setFirstStep(e.target.value)} />
          <Button type="submit" size="md" disabled={firstStep === (p.first_step ?? "")} loading={busy === "patch"}>
            Save
          </Button>
        </form>
      </section>

      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-[650]">First message</span>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="pd-channel">
              Channel
            </label>
            <Select id="pd-channel" className="w-44" value={channel} onChange={(e) => setChannel(e.target.value)}>
              <option value="">Best channel</option>
              {CHANNELS.filter((c) => c !== "email" || p.has_email).map((c) => (
                <option key={c} value={c}>
                  {channelLabel(c)}
                </option>
              ))}
            </Select>
            <Button size="md" icon={<Sparkles className="size-3.5" />} loading={busy === "compose"} onClick={compose}>
              {draft ? "Redraft" : "Draft message"}
            </Button>
          </div>
        </div>
        {draft ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-[12px] text-fg-3">
              <Chip tone="lift">{channelLabel(draft.channel)}</Chip>
              {draft.reason}
            </div>
            {draft.channel === "email" && <Input aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" />}
            <Textarea aria-label="Message" rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
            <div className="flex flex-wrap justify-end gap-2">
              <Button size="sm" variant="ghost" disabled={busy === "save" || (body === draft.body && (subject || null) === (draft.subject || null))} onClick={() => run("save", async () => { await saveDraft(); toast("Draft saved"); })}>
                Save draft
              </Button>
              <Button size="sm" icon={<Copy className="size-3.5" />} loading={busy === "copy"} onClick={copy}>
                Copy & open
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-fg-3">Drafts a short first message from what they built or said. Nothing is sent: you copy it, edit it and send it yourself.</p>
        )}
      </section>

      <div className="flex justify-end border-t border-line pt-4">
        {p.contacted_at ? (
          <Button variant="ghost" loading={busy === "contacted"} onClick={() => contacted(false)}>
            Undo contacted
          </Button>
        ) : (
          <Button variant="primary" icon={<Check className="size-3.5" />} loading={busy === "contacted"} onClick={() => contacted(true)}>
            Mark contacted
          </Button>
        )}
      </div>
    </div>
  );
}
