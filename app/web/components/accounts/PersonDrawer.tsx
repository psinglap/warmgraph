"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { AccountRow, Person } from "@/lib/types";
import { PERSON_TYPES } from "@/lib/types-brand";

type Form = {
  full_name: string; title: string; company_name: string; email: string; person_type: string;
  what_they_did: string; what_they_did_url: string; first_step: string; contact_first: boolean;
  linkedin_url: string; linkedin_mark: string; github_login: string; x_handle: string; bluesky: string; site: string;
  lead_source: string; target_account_id: string;
};

const fromPerson = (p: Person): Form => ({
  full_name: p.full_name, title: p.title ?? "", company_name: p.company_name ?? "", email: p.email ?? "", person_type: p.person_type ?? "",
  what_they_did: p.what_they_did ?? "", what_they_did_url: p.what_they_did_url ?? "", first_step: p.first_step ?? "",
  contact_first: !!p.contact_first, linkedin_url: p.linkedin_url ?? "", linkedin_mark: p.linkedin_mark ?? "",
  github_login: p.github_login ?? "", x_handle: p.x_handle ?? "", bluesky: p.bluesky ?? "", site: p.site ?? "",
  lead_source: p.lead_source ?? "", target_account_id: p.target_account_id ?? "",
});

/** Edit one person's CRM fields: relationship, what they built, first step, contact first, profiles, lead source, target account. */
export function PersonDrawer({ person, onClose }: { person: Person | null; onClose: () => void }) {
  if (!person) return null;
  return <PersonForm key={person.id} person={person} onClose={onClose} />;
}

function PersonForm({ person, onClose }: { person: Person; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [f, setF] = useState<Form>(() => fromPerson(person));
  const [accounts, setAccounts] = useState<Pick<AccountRow, "id" | "name">[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  useEffect(() => {
    let live = true;
    wg<AccountRow[]>("accounts?limit=500")
      .then((rows) => live && setAccounts(rows.map(({ id, name }) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const init = fromPerson(person);
      const body: Record<string, unknown> = {};
      for (const k of Object.keys(f) as (keyof Form)[]) if (f[k] !== init[k]) body[k] = f[k];
      if (Object.keys(body).length) await wg(`people/${person.id}`, { method: "PATCH", body });
      toast(`${f.full_name} saved`);
      onClose();
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open
      onClose={onClose}
      eyebrow="Person"
      title={person.full_name}
      width={520}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!f.full_name.trim()}>Save</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">{(id) => <Input id={id} value={f.full_name} onChange={set("full_name")} />}</Field>
          <Field label="Title">{(id) => <Input id={id} value={f.title} onChange={set("title")} />}</Field>
          <Field label="Current company" hint="As they list it.">{(id) => <Input id={id} value={f.company_name} onChange={set("company_name")} />}</Field>
          <Field label="Target account" hint="The account they help you reach; can differ from where they work.">
            {(id) => (
              <Select id={id} value={f.target_account_id} onChange={set("target_account_id")}>
                <option value="">None</option>
                {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Relationship">
          {(id) => (
            <Select id={id} value={f.person_type} onChange={set("person_type")}>
              <option value="">Not set</option>
              {PERSON_TYPES.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
            </Select>
          )}
        </Field>
        <Field label="What they built or talk about" hint="One factual line; put the issue, PR or post in the link.">
          {(id) => <Textarea id={id} rows={3} value={f.what_they_did} onChange={set("what_they_did")} />}
        </Field>
        <Field label="Link for that">{(id) => <Input id={id} value={f.what_they_did_url} onChange={set("what_they_did_url")} placeholder="https://…" />}</Field>
        <Field label="First step" hint="One concrete step tied to what they did.">{(id) => <Input id={id} value={f.first_step} onChange={set("first_step")} />}</Field>
        <Toggle checked={f.contact_first} onChange={(v) => setF({ ...f, contact_first: v })} label="Contact first" showLabel />

        <div className="eyebrow pt-2">Profiles</div>
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_150px]">
          <Field label="LinkedIn">{(id) => <Input id={id} value={f.linkedin_url} onChange={set("linkedin_url")} placeholder="https://www.linkedin.com/in/…" />}</Field>
          <Field label="LinkedIn match">
            {(id) => (
              <Select id={id} value={f.linkedin_mark} onChange={set("linkedin_mark")}>
                <option value="">Not checked</option>
                <option value="self">Listed by them ✓</option>
                <option value="probable">Probable</option>
                <option value="search">Search only</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="GitHub username">{(id) => <Input id={id} value={f.github_login} onChange={set("github_login")} />}</Field>
          <Field label="X handle">{(id) => <Input id={id} value={f.x_handle} onChange={set("x_handle")} placeholder="@…" />}</Field>
          <Field label="Bluesky">{(id) => <Input id={id} value={f.bluesky} onChange={set("bluesky")} placeholder="https://bsky.app/profile/…" />}</Field>
          <Field label="Website">{(id) => <Input id={id} value={f.site} onChange={set("site")} placeholder="https://…" />}</Field>
          <Field label="Email" hint="Work email first. Never shown outside Accounts.">{(id) => <Input id={id} type="email" value={f.email} onChange={set("email")} />}</Field>
          <Field label="Lead source">{(id) => <Input id={id} value={f.lead_source} onChange={set("lead_source")} placeholder="e.g. Market map" />}</Field>
        </div>
        <ApiNotice error={error} />
      </div>
    </Drawer>
  );
}
