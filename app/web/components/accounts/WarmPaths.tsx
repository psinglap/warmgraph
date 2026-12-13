"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Flame, Pencil } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Input } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { SENIORITY_LABEL, type NetworkPerson } from "@/lib/types-brand";

/** Who on the team knows whom at this account, most senior and technical first. */
export function WarmPaths({ people }: { people: NetworkPerson[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? people : people.slice(0, 8);
  return (
    <Card>
      <CardHeader eyebrow="Network" title="Warm paths" hint={people.length ? "Ask the teammate who knows them for an intro." : undefined} />
      {people.length === 0 ? (
        <EmptyState className="py-6" icon={<Flame className="size-4" />} title="No warm path yet">
          No one on the team is connected to someone here.{" "}
          <Link href="/settings?tab=import" className="underline">
            Upload LinkedIn connections
          </Link>{" "}
          or reach them through public signals.
        </EmptyState>
      ) : (
        <ul className="space-y-0.5 px-2 pb-2">
          {shown.map((p) => (
            <li key={p.person_id} className="rounded-[10px] px-3 py-2 hover:bg-surface-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {p.linkedin_url ? (
                  <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-[13px] font-[600] text-fg hover:underline">
                    {p.full_name}
                  </a>
                ) : (
                  <span className="text-[13px] font-[600] text-fg">{p.full_name}</span>
                )}
                {p.seniority && <Chip tone="outline">{SENIORITY_LABEL[p.seniority]}</Chip>}
                {p.technical && <Chip>Technical</Chip>}
              </div>
              {p.title && <div className="truncate text-[12px] text-fg-2">{p.title}</div>}
              <div className="mt-0.5 text-[12px] text-fg-3">
                Known by {p.known_by.map((k) => k.name ?? k.initials).join(", ")}
                {p.several && <span className="text-ok"> · {p.known_by.length} of you</span>}
              </div>
            </li>
          ))}
          {people.length > 8 && (
            <li className="px-3 pt-1">
              <Button size="sm" variant="ghost" onClick={() => setAll(!all)}>
                {all ? "Show top 8" : `Show all ${people.length}`}
              </Button>
            </li>
          )}
        </ul>
      )}
    </Card>
  );
}

const LINKS = [
  { key: "slide_url", label: "One-slide pitch" },
  { key: "kit_url", label: "Trial kit" },
  { key: "repo_url", label: "Kit repo" },
] as const;

/** Pitch and kit links for the account, plus a note on the tech leader. */
export function KitLinks({ accountId, values }: { accountId: string; values: Record<string, string | null> }) {
  const router = useRouter();
  const toast = useToast();
  const init = { slide_url: values.slide_url ?? "", kit_url: values.kit_url ?? "", repo_url: values.repo_url ?? "", leader_note: values.leader_note ?? "" };
  const [editing, setEditing] = useState(false);
  const [f, setF] = useState(init);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const any = LINKS.some((l) => values[l.key]) || values.leader_note;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await wg(`accounts/${accountId}`, { method: "PATCH", body: f });
      toast("Links saved");
      setEditing(false);
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        eyebrow="Kit"
        title="Pitch and kit"
        action={
          !editing && (
            <IconButton label="Edit links" onClick={() => { setF(init); setEditing(true); }}>
              <Pencil className="size-3.5" />
            </IconButton>
          )
        }
      />
      <div className="px-5 pb-5">
        {editing ? (
          <form onSubmit={save} className="space-y-3">
            {LINKS.map((l) => (
              <Field key={l.key} label={l.label}>
                {(id) => <Input id={id} value={f[l.key]} onChange={(e) => setF({ ...f, [l.key]: e.target.value })} placeholder="https://…" />}
              </Field>
            ))}
            <Field label="Tech leader" hint="Name and title of the person who owns the decision.">
              {(id) => <Input id={id} value={f.leader_note} onChange={(e) => setF({ ...f, leader_note: e.target.value })} />}
            </Field>
            <ApiNotice error={error} />
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
              <Button size="sm" type="submit" variant="primary" loading={busy}>Save</Button>
            </div>
          </form>
        ) : any ? (
          <ul className="space-y-1.5 text-[13px]">
            {LINKS.filter((l) => values[l.key]).map((l) => (
              <li key={l.key}>
                <a href={values[l.key]!} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-fg hover:underline">
                  {l.label} <ExternalLink className="size-3 text-fg-3" aria-hidden />
                </a>
              </li>
            ))}
            {values.leader_note && (
              <li className="text-fg-2">
                <span className="font-[600] text-fg">Tech leader: </span>
                {values.leader_note}
              </li>
            )}
          </ul>
        ) : (
          <p className="text-[13px] text-fg-2">No pitch or kit links yet. Add the one-slide pitch, trial kit and repo when they exist.</p>
        )}
      </div>
    </Card>
  );
}
