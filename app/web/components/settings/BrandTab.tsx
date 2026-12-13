"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import type { Brand, BrandAsset, BrandColor, BrandTerm, ColorRole } from "@/lib/types-brand";
import { BrandSuggest } from "./BrandSuggest";
import { Panel } from "./shared";

const HEX = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const normHex = (v: string) => {
  const m = HEX.exec(v.trim());
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
};

const ROLES: { key: ColorRole; label: string }[] = [
  { key: "primary", label: "Primary / background" },
  { key: "accent", label: "Accent" },
  { key: "status", label: "Failure / status" },
  { key: "neutral", label: "Neutral / muted" },
];

/** Shared call helper: runs a request, toasts, refreshes the server data, keeps the error for the section. */
function useCall() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const run = async (path: string, init: { method?: string; body?: unknown }, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await wg(path, init);
      toast(msg);
      router.refresh();
      return true;
    } catch (e) {
      setError(toNotice(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export function BrandTab({ brand, website }: { brand: Brand; website: string | null }) {
  return (
    <div className="space-y-5">
      <Panel
        title="Brand"
        hint={
          <>
            How {brand.product_name || "the product"} looks and sounds. Every draft, reply, post and brief reads this first. Every change is logged with
            its date under Changes.
          </>
        }
        action={<BrandSuggest website={website} />}
      >
        <ul className="grid gap-1.5 text-[12.5px] text-fg-2 sm:grid-cols-2">
          <li>Say the product name, not &ldquo;we&rdquo;, in titles and subtitles.</li>
          <li>Never name a competitor unless asked; don&apos;t demean anyone.</li>
          <li>No hype words or unprovable claims; every claim needs a source.</li>
          <li>Use only your own logo files; never redraw or recolour them.</li>
        </ul>
      </Panel>

      <TextSection title="Sources" hint="Where the shared brand files live: logo files, brand guide, one-pagers, decks." field="sources" value={brand.sources} rows={3} placeholder="Logo files: https://… · Brand guide: https://…" />

      <Panel title="Names" hint="What to call the product and its parts, and the wrong forms people write.">
        <TermList kind="name" items={brand.names} sayLabel="Say" noteLabel="Don't say" empty="No names yet. Add the product name and its parts." />
      </Panel>

      <TextSection title="Narrative" hint="4–6 plain lines: the problem · who has it · why now · how the product answers · proof." field="narrative" value={brand.narrative} rows={6} />

      <VoiceSection brand={brand} />

      <Panel title="Words and claims to avoid" hint="Hype words, competitor names, claims you can't prove. Drafts never use them.">
        <TermList kind="avoid" items={brand.avoid} sayLabel="Word or claim" noteLabel="Why, or what to say instead" empty="Nothing listed yet." />
      </Panel>

      <LogosSection brand={brand} />

      <ColorsSection colors={brand.colors} />

      <FontsSection fonts={brand.fonts} />

      <TextSection title="Images and charts" hint="Style rules for images, diagrams and charts." field="image_style" value={brand.image_style} rows={4} />

      <ChangesSection brand={brand} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────── text sections

function TextSection({ title, hint, field, value, rows, placeholder }: { title: string; hint: string; field: string; value: string | null; rows: number; placeholder?: string }) {
  const [text, setText] = useState(value ?? "");
  const { busy, error, run } = useCall();
  const dirty = text.trim() !== (value ?? "").trim();
  return (
    <Panel title={title} hint={hint}>
      <Textarea aria-label={title} rows={rows} value={text} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
      <ApiNotice error={error} className="mt-3" />
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="primary" loading={busy} disabled={!dirty} onClick={() => run("brand", { method: "PATCH", body: { [field]: text } }, `${title} saved`)}>
          Save
        </Button>
      </div>
    </Panel>
  );
}

function VoiceSection({ brand }: { brand: Brand }) {
  const init = { voice: brand.voice ?? "", voice_good: brand.voice_good ?? "", voice_bad: brand.voice_bad ?? "" };
  const [v, setV] = useState(init);
  const { busy, error, run } = useCall();
  const dirty = JSON.stringify(v) !== JSON.stringify(init);
  return (
    <Panel title="Voice" hint="One line on how it sounds, with a good and a bad example.">
      <div className="space-y-4">
        <Field label="Voice">{(id) => <Input id={id} value={v.voice} onChange={(e) => setV({ ...v, voice: e.target.value })} placeholder="Plain, exact, engineer to engineer" />}</Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Good example">{(id) => <Textarea id={id} rows={3} value={v.voice_good} onChange={(e) => setV({ ...v, voice_good: e.target.value })} />}</Field>
          <Field label="Bad example">{(id) => <Textarea id={id} rows={3} value={v.voice_bad} onChange={(e) => setV({ ...v, voice_bad: e.target.value })} />}</Field>
        </div>
      </div>
      <ApiNotice error={error} className="mt-3" />
      <div className="mt-3 flex justify-end">
        <Button size="sm" variant="primary" loading={busy} disabled={!dirty} onClick={() => run("brand", { method: "PATCH", body: v }, "Voice saved")}>
          Save
        </Button>
      </div>
    </Panel>
  );
}

// ─────────────────────────────────────────────────────────── names / words to avoid

function TermList({ kind, items, sayLabel, noteLabel, empty }: { kind: "name" | "avoid"; items: BrandTerm[]; sayLabel: string; noteLabel: string; empty: string }) {
  const [term, setTerm] = useState("");
  const [note, setNote] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ term: "", note: "" });
  const { busy, error, run } = useCall();

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!term.trim()) return;
    if (await run("brand/terms", { body: { kind, term: term.trim(), note: note.trim() || null } }, `"${term.trim()}" added`)) {
      setTerm("");
      setNote("");
    }
  };

  return (
    <div>
      {items.length === 0 ? (
        <p className="text-[13px] text-fg-2">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[13px]">
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="eyebrow py-2 pr-3 font-[600]">{sayLabel}</th>
                <th scope="col" className="eyebrow py-2 pr-3 font-[600]">{noteLabel}</th>
                <th scope="col" className="w-20"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {items.map((t) =>
                editing === t.id ? (
                  <tr key={t.id} className="border-b border-line last:border-0">
                    <td className="py-2 pr-2"><Input aria-label={sayLabel} value={draft.term} onChange={(e) => setDraft({ ...draft, term: e.target.value })} /></td>
                    <td className="py-2 pr-2"><Input aria-label={noteLabel} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} /></td>
                    <td className="py-2 text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button size="sm" variant="primary" loading={busy} disabled={!draft.term.trim()}
                          onClick={async () => (await run(`brand/terms/${t.id}`, { method: "PATCH", body: draft }, "Saved")) && setEditing(null)}>
                          Save
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={t.id} className="border-b border-line last:border-0">
                    <td className="py-2 pr-3 font-[600] text-fg">{t.term}</td>
                    <td className="py-2 pr-3 text-fg-2">{t.note || <span className="text-fg-3">–</span>}</td>
                    <td className="py-1 text-right">
                      <div className="flex justify-end">
                        <IconButton label={`Edit ${t.term}`} onClick={() => { setEditing(t.id); setDraft({ term: t.term, note: t.note ?? "" }); }}>
                          <Pencil className="size-3.5" />
                        </IconButton>
                        <IconButton label={`Remove ${t.term}`} onClick={() => run(`brand/terms/${t.id}`, { method: "DELETE" }, `"${t.term}" removed`)}>
                          <Trash2 className="size-3.5" />
                        </IconButton>
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
        <Input aria-label={sayLabel} placeholder={sayLabel} value={term} onChange={(e) => setTerm(e.target.value)} />
        <Input aria-label={noteLabel} placeholder={noteLabel} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" loading={busy} disabled={!term.trim()} icon={<Plus className="size-3.5" />}>Add</Button>
      </form>
      <ApiNotice error={error} className="mt-3" />
    </div>
  );
}

// ─────────────────────────────────────────────────────────── logos

function LogosSection({ brand }: { brand: Brand }) {
  const [form, setForm] = useState({ kind: "logo_light", name: "", url: "", value: "" });
  const { busy, error, run } = useCall();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run("brand/assets", { body: { ...form, value: form.value || null } }, "Logo added")) setForm({ kind: form.kind, name: "", url: "", value: "" });
  };
  return (
    <>
      <Panel title="Logos" hint="Links to the owner's own logo files, and where each one is used. Files stay where you keep them.">
        {brand.logos.length === 0 ? (
          <p className="text-[13px] text-fg-2">No logos yet. Add a link to each logo file.</p>
        ) : (
          <ul className="divide-y divide-line">
            {brand.logos.map((l) => (
              <AssetRow key={l.id} a={l} kindLabel={l.kind === "logo_dark" ? "Dark backgrounds" : "Light backgrounds"} onDelete={() => run(`brand/assets/${l.id}`, { method: "DELETE" }, "Logo removed")} />
            ))}
          </ul>
        )}
        <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[170px_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto]">
          <Select aria-label="Background" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
            <option value="logo_light">For light backgrounds</option>
            <option value="logo_dark">For dark backgrounds</option>
          </Select>
          <Input aria-label="Logo name" placeholder="Name, e.g. Wordmark" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <Input aria-label="Link to the file" placeholder="https://… (SVG or PNG)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
          <Input aria-label="Use on" placeholder="Use on, e.g. slides" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          <Button type="submit" loading={busy} disabled={!form.name.trim() || !form.url.trim()} icon={<Plus className="size-3.5" />}>Add</Button>
        </form>
        <ApiNotice error={error} className="mt-3" />
      </Panel>
      <TextSection title="Logo rules" hint="Clear space, minimum size, what never to do with the logo." field="logo_rules" value={brand.logo_rules} rows={3} />
    </>
  );
}

function AssetRow({ a, kindLabel, onDelete }: { a: BrandAsset; kindLabel?: string; onDelete: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
      <span className="text-[13.5px] font-[600] text-fg">{a.name}</span>
      {kindLabel && <Chip tone="outline">{kindLabel}</Chip>}
      {a.value && <span className="text-[12.5px] text-fg-2">{a.value}</span>}
      {a.url && (
        <a href={a.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1 text-[12.5px] text-fg-2 hover:text-fg">
          <span className="max-w-[260px] truncate">{a.url.replace(/^https?:\/\//, "")}</span>
          <ExternalLink className="size-3 shrink-0" aria-hidden />
        </a>
      )}
      <IconButton label={`Remove ${a.name}`} className="ml-auto" onClick={onDelete}>
        <Trash2 className="size-3.5" />
      </IconButton>
    </li>
  );
}

// ─────────────────────────────────────────────────────────── colours

function Swatch({ hex, dark, label }: { hex: string; dark: boolean; label: string }) {
  return (
    <div className={dark ? "rounded-[10px] bg-[#16131c] p-2" : "rounded-[10px] border border-line bg-white p-2"}>
      <div className="h-9 rounded-[7px] ring-1 ring-black/10" style={{ background: hex }} aria-hidden />
      <div className={`mt-1.5 flex items-center justify-between font-mono text-[11px] ${dark ? "text-[#d9d4e3]" : "text-[#4a4152]"}`}>
        <span>{label}</span>
        <span>{hex}</span>
      </div>
    </div>
  );
}

function ColorForm({ initial, onSave, onCancel, busy, submitLabel }: { initial: Omit<BrandColor, "id" | "position">; onSave: (c: Omit<BrandColor, "id" | "position">) => void; onCancel?: () => void; busy: boolean; submitLabel: string }) {
  const [c, setC] = useState(initial);
  const light = normHex(c.light);
  const dark = normHex(c.dark);
  const valid = !!(c.name.trim() && light && dark);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) onSave({ ...c, light: light!, dark: dark! });
      }}
      className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[170px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]"
    >
      <Select aria-label="Role" value={c.role} onChange={(e) => setC({ ...c, role: e.target.value as ColorRole })}>
        {ROLES.map((r) => (
          <option key={r.key} value={r.key}>{r.label}</option>
        ))}
      </Select>
      <Input aria-label="Colour name" placeholder="Name, e.g. Ink" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
      <HexInput label="Light" value={c.light} onChange={(v) => setC({ ...c, light: v })} />
      <HexInput label="Dark" value={c.dark} onChange={(v) => setC({ ...c, dark: v })} />
      <div className="flex gap-1">
        {onCancel && <Button variant="ghost" onClick={onCancel}>Cancel</Button>}
        <Button type="submit" loading={busy} disabled={!valid} icon={onCancel ? undefined : <Plus className="size-3.5" />}>{submitLabel}</Button>
      </div>
      {(c.light && !light) || (c.dark && !dark) ? <p className="text-[12px] text-crit sm:col-span-2 lg:col-span-5">Use a hex colour like #1a2b3c.</p> : null}
    </form>
  );
}

function HexInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const hex = normHex(value) ?? "#000000";
  return (
    <div className="flex items-center gap-1.5">
      <input type="color" aria-label={`${label} colour picker`} value={hex} onChange={(e) => onChange(e.target.value)} className="h-9 w-9 shrink-0 cursor-pointer rounded-[8px] border border-line-strong bg-surface p-0.5" />
      <Input aria-label={`${label} hex`} placeholder={`${label} #hex`} value={value} onChange={(e) => onChange(e.target.value)} className="font-mono" />
    </div>
  );
}

function ColorsSection({ colors }: { colors: BrandColor[] }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [formKey, setFormKey] = useState(0);
  const { busy, error, run } = useCall();
  return (
    <Panel title="Colours" hint="Every colour has a role and a value for light and for dark backgrounds.">
      {colors.length === 0 ? (
        <p className="text-[13px] text-fg-2">No colours yet. Add the primary colour first, or use Suggest from website.</p>
      ) : (
        <div className="space-y-5">
          {ROLES.filter((r) => colors.some((c) => c.role === r.key)).map((r) => (
            <div key={r.key}>
              <div className="eyebrow mb-2">{r.label}</div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {colors.filter((c) => c.role === r.key).map((c) =>
                  editing === c.id ? (
                    <div key={c.id} className="rounded-[12px] border border-line p-3 sm:col-span-2 lg:col-span-3">
                      <ColorForm
                        initial={{ role: c.role, name: c.name, light: c.light, dark: c.dark }}
                        busy={busy}
                        submitLabel="Save"
                        onCancel={() => setEditing(null)}
                        onSave={async (v) => (await run(`brand/colors/${c.id}`, { method: "PUT", body: v }, "Colour saved")) && setEditing(null)}
                      />
                    </div>
                  ) : (
                    <div key={c.id} className="rounded-[12px] border border-line p-3">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="truncate text-[13.5px] font-[600] text-fg">{c.name}</span>
                        <div className="flex shrink-0">
                          <IconButton label={`Edit ${c.name}`} onClick={() => setEditing(c.id)}><Pencil className="size-3.5" /></IconButton>
                          <IconButton label={`Remove ${c.name}`} onClick={() => run(`brand/colors/${c.id}`, { method: "DELETE" }, `${c.name} removed`)}><Trash2 className="size-3.5" /></IconButton>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <Swatch hex={c.light} dark={false} label="Light" />
                        <Swatch hex={c.dark} dark label="Dark" />
                      </div>
                    </div>
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="mt-5">
        <ColorForm
          key={formKey}
          initial={{ role: colors.length ? "accent" : "primary", name: "", light: "", dark: "" }}
          busy={busy}
          submitLabel="Add"
          onSave={async (v) => (await run("brand/colors", { body: v }, `${v.name} added`)) && setFormKey((k) => k + 1)}
        />
      </div>
      <ApiNotice error={error} className="mt-3" />
    </Panel>
  );
}

// ─────────────────────────────────────────────────────────── fonts

function FontsSection({ fonts }: { fonts: BrandAsset[] }) {
  const [form, setForm] = useState({ name: "", value: "headings", url: "" });
  const { busy, error, run } = useCall();
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run("brand/assets", { body: { kind: "font", name: form.name.trim(), value: form.value, url: form.url.trim() || null } }, `${form.name.trim()} added`))
      setForm({ name: "", value: form.value, url: "" });
  };
  return (
    <Panel title="Fonts" hint="Headings, body and code.">
      {fonts.length === 0 ? (
        <p className="text-[13px] text-fg-2">No fonts yet.</p>
      ) : (
        <ul className="divide-y divide-line">
          {fonts.map((f) => (
            <AssetRow key={f.id} a={f} onDelete={() => run(`brand/assets/${f.id}`, { method: "DELETE" }, `${f.name} removed`)} />
          ))}
        </ul>
      )}
      <form onSubmit={add} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_140px_minmax(0,1.3fr)_auto]">
        <Input aria-label="Font name" placeholder="Font name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        <Select aria-label="Used for" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })}>
          <option value="headings">Headings</option>
          <option value="body">Body</option>
          <option value="code">Code</option>
        </Select>
        <Input aria-label="Link (optional)" placeholder="Link (optional)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        <Button type="submit" loading={busy} disabled={!form.name.trim()} icon={<Plus className="size-3.5" />}>Add</Button>
      </form>
      <ApiNotice error={error} className="mt-3" />
    </Panel>
  );
}

// ─────────────────────────────────────────────────────────── changes

function ChangesSection({ brand }: { brand: Brand }) {
  const [note, setNote] = useState("");
  const [all, setAll] = useState(false);
  const { busy, error, run } = useCall();
  const shown = all ? brand.changes : brand.changes.slice(0, 12);
  return (
    <Panel title="Changes" hint="Every change to the brand, dated. Add a line when you correct wording or design elsewhere.">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (note.trim() && (await run("brand/changes", { body: { text: note.trim() } }, "Change noted"))) setNote("");
        }}
        className="mb-4 flex gap-2"
      >
        <Input aria-label="Describe a correction" placeholder="e.g. Use “Cloud” only with the product name" value={note} onChange={(e) => setNote(e.target.value)} />
        <Button type="submit" loading={busy} disabled={!note.trim()}>Add</Button>
      </form>
      <ApiNotice error={error} className="mb-3" />
      {brand.changes.length === 0 ? (
        <p className="text-[13px] text-fg-2">No changes yet.</p>
      ) : (
        <ul className="space-y-1.5">
          {shown.map((c) => (
            <li key={c.id} className="flex gap-3 text-[13px]">
              <span className="num w-24 shrink-0 text-fg-3">{fmtDate(c.at)}</span>
              <span className="min-w-0 text-fg">
                {c.change_text}
                {c.changed_by && <span className="text-fg-3"> · {c.changed_by}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
      {brand.changes.length > 12 && (
        <Button size="sm" variant="ghost" className="mt-3" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${brand.changes.length}`}
        </Button>
      )}
    </Panel>
  );
}
