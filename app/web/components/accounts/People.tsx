"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ExternalLink, Flame, Mail, Pencil, Plus, Star, UserRound } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate, initials } from "@/lib/format";
import type { Person } from "@/lib/types";
import type { PersonSignal } from "@/lib/types-companies";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { PERSON_TYPES, personTypeLabel } from "@/lib/types-brand";
import { PersonDrawer } from "./PersonDrawer";

type PersonWithSignals = Person & { signals?: PersonSignal[] };

const EMPTY = { full_name: "", title: "", email: "", linkedin_url: "", person_type: "" };

export function People({ accountId, accountName, people }: { accountId: string; accountName?: string; people: Person[] }) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [filter, setFilter] = useState("all");
  const [editing, setEditing] = useState<Person | null>(null);

  const types = useMemo(() => PERSON_TYPES.filter((t) => people.some((p) => p.person_type === t.key)), [people]);
  const contactFirst = people.filter((p) => p.contact_first).length;
  const shown = people.filter((p) => (filter === "all" ? true : filter === "first" ? p.contact_first : p.person_type === filter));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.full_name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await wg(`accounts/${accountId}/people`, {
        body: Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim() || null])),
      });
      toast(`${form.full_name.trim()} added`);
      setForm(EMPTY);
      setAdding(false);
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
        eyebrow="People"
        title={`${people.length} ${people.length === 1 ? "person" : "people"}`}
        action={
          !adding && (
            <Button size="sm" variant="ghost" onClick={() => setAdding(true)} icon={<Plus className="size-3.5" />}>
              Add person
            </Button>
          )
        }
      />
      {adding && (
        <form onSubmit={save} className="mx-5 mb-4 grid gap-2 rounded-[12px] border border-line bg-surface-2 p-3 sm:grid-cols-2">
          <Input autoFocus aria-label="Full name" placeholder="Full name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <Input aria-label="Title" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Input aria-label="Email" type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input aria-label="LinkedIn URL" placeholder="LinkedIn URL" value={form.linkedin_url} onChange={(e) => setForm({ ...form, linkedin_url: e.target.value })} />
          <Select aria-label="Relationship" value={form.person_type} onChange={(e) => setForm({ ...form, person_type: e.target.value })} className="sm:col-span-2">
            <option value="">Relationship (optional)</option>
            {PERSON_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </Select>
          {error && <ApiNotice error={error} className="sm:col-span-2" />}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="sm" loading={busy} disabled={!form.full_name.trim()}>
              Add person
            </Button>
          </div>
        </form>
      )}
      {people.length > 1 && (contactFirst > 0 || types.length > 1) && (
        <div className="mx-5 mb-2 flex flex-wrap gap-1.5">
          <FilterChip active={filter === "all"} onClick={() => setFilter("all")} count={people.length}>
            All
          </FilterChip>
          {contactFirst > 0 && (
            <FilterChip active={filter === "first"} onClick={() => setFilter("first")} count={contactFirst}>
              Contact first
            </FilterChip>
          )}
          {types.map((t) => (
            <FilterChip key={t.key} active={filter === t.key} onClick={() => setFilter(t.key)} count={people.filter((p) => p.person_type === t.key).length}>
              {t.label}
            </FilterChip>
          ))}
        </div>
      )}
      {people.length === 0 && !adding ? (
        <EmptyState className="py-6" icon={<UserRound className="size-4" />} title="No people yet">
          Add who you&apos;d talk to. A warm path shows when someone on your team knows them.
        </EmptyState>
      ) : (
        <ul className="px-2 pb-2">
          {shown.map((p) => (
            <PersonRow key={p.id} p={p} accountId={accountId} accountName={accountName} onEdit={() => setEditing(p)} />
          ))}
        </ul>
      )}
      <PersonDrawer person={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

function linkedInSearch(p: Person) {
  const q = [p.full_name, p.company_name].filter(Boolean).join(" ");
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent(q)}`;
}

const ext = { target: "_blank", rel: "noopener noreferrer" } as const;
const linkCls = "inline-flex items-center gap-0.5 hover:text-fg";

function Profiles({ p }: { p: Person }) {
  const items: React.ReactNode[] = [];
  if (p.github_login)
    items.push(
      <a key="gh" href={`https://github.com/${p.github_login}`} {...ext} className={linkCls}>
        GitHub
      </a>,
    );
  if (p.linkedin_url)
    items.push(
      <a key="li" href={p.linkedin_url} {...ext} className={linkCls} title={p.linkedin_mark === "probable" ? "Probable match: check before you write" : undefined}>
        LinkedIn{p.linkedin_mark === "self" ? " ✓" : p.linkedin_mark === "probable" ? " ?" : ""}
      </a>,
    );
  else
    items.push(
      <a key="lis" href={linkedInSearch(p)} {...ext} className={linkCls}>
        Search LinkedIn
      </a>,
    );
  if (p.x_handle)
    items.push(
      <a key="x" href={`https://x.com/${p.x_handle.replace(/^@/, "")}`} {...ext} className={linkCls}>
        X
      </a>,
    );
  if (p.bluesky)
    items.push(
      <a key="bs" href={p.bluesky} {...ext} className={linkCls}>
        Bluesky
      </a>,
    );
  if (p.site)
    items.push(
      <a key="site" href={p.site} {...ext} className={linkCls}>
        Site
      </a>,
    );
  return (
    <div className="flex flex-wrap items-center gap-x-1.5 text-[12px] text-fg-3">
      {items.map((it, i) => (
        <span key={i} className="inline-flex items-center gap-1.5">
          {i > 0 && <span aria-hidden>·</span>}
          {it}
        </span>
      ))}
    </div>
  );
}

function PersonRow({ p, accountId, accountName, onEdit }: { p: Person; accountId: string; accountName?: string; onEdit: () => void }) {
  const here = p.account_id === accountId;
  const targetElsewhere = p.target_account_id && p.target_account_id !== accountId;
  return (
    <li className="flex items-start gap-3 rounded-[10px] px-3 py-2.5 hover:bg-surface-2">
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-3 text-[11px] font-[700] text-fg-2">{initials(p.full_name)}</span>
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[13.5px] font-[600] text-fg">{p.full_name}</span>
          {p.contact_first && (
            <Chip tone="new">
              <span className="inline-flex items-center gap-1">
                <Star className="size-3" aria-hidden /> Contact first
              </span>
            </Chip>
          )}
          {p.warm && (
            <Chip tone="ok" title="Someone on your team knows this person">
              <span className="inline-flex items-center gap-1">
                <Flame className="size-3" aria-hidden /> Warm path
              </span>
            </Chip>
          )}
          {p.person_type && <Chip tone="lift">{personTypeLabel(p.person_type)}</Chip>}
        </div>
        <div className="text-[12px] text-fg-2">
          {[p.title, p.company_name, p.location].filter(Boolean).join(" · ")}
          {p.lead_source === "signal" && <span className="text-fg-3"> · Found from a public signal</span>}
          {!here && accountName && <span className="text-fg-3"> · Target account: {accountName}</span>}
          {here && targetElsewhere && p.target_account_name && <span className="text-fg-3"> · Target account: {p.target_account_name}</span>}
        </div>
        {p.what_they_did && (
          <p className="text-[12.5px] text-fg">
            {p.what_they_did}
            {p.what_they_did_url && (
              <a href={p.what_they_did_url} {...ext} className="ml-1 inline-flex items-center text-fg-3 hover:text-fg" aria-label="Source">
                <ExternalLink className="size-3" />
              </a>
            )}
          </p>
        )}
        {(p as PersonWithSignals).signals?.length ? (
          <ul className="space-y-0.5">
            {(p as PersonWithSignals).signals!.slice(0, 3).map((s) => (
              <li key={s.id} className="flex items-center gap-1.5 text-[12px] text-fg-2">
                <PlatformDot platform={s.platform} />
                {s.link ? (
                  <a href={s.link} {...ext} className="truncate hover:underline">
                    {s.title}
                  </a>
                ) : (
                  <span className="truncate">{s.title}</span>
                )}
                <span className="shrink-0 text-fg-3">· {fmtDate(s.at)}</span>
              </li>
            ))}
          </ul>
        ) : null}
        {p.first_step && (
          <p className="text-[12.5px] text-fg-2">
            <span className="font-[600] text-fg">First step: </span>
            {p.first_step}
          </p>
        )}
        <Profiles p={p} />
      </div>
      <div className="flex shrink-0 items-center gap-1 text-fg-3">
        {p.email && (
          <span title={`${p.email}${p.email_status ? ` (${p.email_status})` : ""}`} className="inline-flex items-center gap-1 text-[12px]">
            <Mail className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">{p.email_status === "verified" ? "Verified" : "Email"}</span>
          </span>
        )}
        <IconButton label={`Edit ${p.full_name}`} onClick={onEdit}>
          <Pencil className="size-3.5" />
        </IconButton>
      </div>
    </li>
  );
}
