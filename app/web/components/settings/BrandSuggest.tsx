"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { BrandDraft, BrandSuggestion } from "@/lib/types-brand";

/** "Suggest from website": drafts names, narrative, voice, colours and fonts from the homepage + CSS. Nothing is saved
 *  until the person ticks what to keep and presses Save. */
export function BrandSuggest({ website }: { website: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [s, setS] = useState<BrandSuggestion | null>(null);
  const [d, setD] = useState<BrandDraft | null>(null);
  const [keep, setKeep] = useState<Record<string, boolean>>({});

  const fetchDraft = async () => {
    setOpen(true);
    setLoading(true);
    setError(null);
    setS(null);
    try {
      const r = await wg<BrandSuggestion>("brand/suggest", { method: "POST" });
      setS(r);
      setD(r.draft);
      const k: Record<string, boolean> = { product_name: !!r.draft.product_name, narrative: !!r.draft.narrative, voice: !!r.draft.voice };
      r.draft.names.forEach((_, i) => (k[`name${i}`] = true));
      r.draft.colors.forEach((_, i) => (k[`color${i}`] = true));
      r.draft.fonts.forEach((_, i) => (k[`font${i}`] = true));
      setKeep(k);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setLoading(false);
    }
  };

  const save = async () => {
    if (!d) return;
    setSaving(true);
    setError(null);
    try {
      if (keep.product_name && d.product_name.trim()) await wg("profile", { method: "PUT", body: { product_name: d.product_name.trim() } });
      const text: Record<string, string> = {};
      if (keep.narrative && d.narrative.trim()) text.narrative = d.narrative;
      if (keep.voice && d.voice.trim()) text.voice = d.voice;
      if (Object.keys(text).length) await wg("brand", { method: "PATCH", body: text });
      for (const [i, n] of d.names.entries())
        if (keep[`name${i}`] && n.say.trim()) await wg("brand/terms", { body: { kind: "name", term: n.say.trim(), note: n.dont.trim() || null } });
      for (const [i, c] of d.colors.entries()) if (keep[`color${i}`]) await wg("brand/colors", { body: c });
      for (const [i, f] of d.fonts.entries())
        if (keep[`font${i}`]) await wg("brand/assets", { body: { kind: "font", name: f.name, value: ["headings", "body", "code"].includes(f.use) ? f.use : null } });
      toast("Brand updated from the draft");
      setOpen(false);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setSaving(false);
    }
  };

  const tick = (k: string, label: React.ReactNode) => (
    <label className="flex items-center gap-2 text-[13px] text-fg">
      <input type="checkbox" className="size-4 accent-[var(--main)]" checked={!!keep[k]} onChange={(e) => setKeep({ ...keep, [k]: e.target.checked })} />
      {label}
    </label>
  );
  const anyKept = Object.values(keep).some(Boolean);

  return (
    <>
      <Button size="sm" onClick={fetchDraft} disabled={!website} icon={<Wand2 className="size-3.5" />} title={website ? `Read ${website}` : "Add your website first"}>
        Suggest from website
      </Button>
      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        eyebrow="Brand"
        title="Draft from your website"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>Discard</Button>
            <Button variant="primary" onClick={save} loading={saving} disabled={!d || !anyKept || loading}>Save what&apos;s ticked</Button>
          </>
        }
      >
        {loading && <p className="text-[13px] text-fg-2">Reading {website} and its stylesheets…</p>}
        <ApiNotice error={error} className="mb-4" />
        {s && d && (
          <div className="space-y-6">
            <Notice tone={s.used_model ? "info" : "warn"}>
              {s.used_model
                ? "A draft from your homepage. Check every line; nothing is saved until you press Save."
                : "No AI model is connected, so only colours, fonts and the page title were read. Fill in the rest by hand."}{" "}
              <a href={s.source} target="_blank" rel="noopener noreferrer" className="underline">Source</a>
            </Notice>

            <section className="space-y-2">
              {tick("product_name", <span className="font-[600]">Product name</span>)}
              <Input aria-label="Product name" value={d.product_name} onChange={(e) => setD({ ...d, product_name: e.target.value })} />
            </section>

            {d.names.length > 0 && (
              <section className="space-y-2">
                <div className="eyebrow">Names</div>
                {d.names.map((n, i) => (
                  <div key={i} className="flex items-center gap-2">
                    {tick(`name${i}`, <span className="sr-only">Keep {n.say}</span>)}
                    <Input aria-label="Say" value={n.say} onChange={(e) => setD({ ...d, names: d.names.map((x, j) => (j === i ? { ...x, say: e.target.value } : x)) })} />
                    <Input aria-label="Don't say" placeholder="Don't say" value={n.dont} onChange={(e) => setD({ ...d, names: d.names.map((x, j) => (j === i ? { ...x, dont: e.target.value } : x)) })} />
                  </div>
                ))}
              </section>
            )}

            <section className="space-y-2">
              {tick("narrative", <span className="font-[600]">Narrative</span>)}
              <Textarea aria-label="Narrative" rows={6} value={d.narrative} onChange={(e) => setD({ ...d, narrative: e.target.value })} />
            </section>

            <section className="space-y-2">
              {tick("voice", <span className="font-[600]">Voice</span>)}
              <Input aria-label="Voice" value={d.voice} onChange={(e) => setD({ ...d, voice: e.target.value })} />
            </section>

            {d.colors.length > 0 && (
              <section className="space-y-2">
                <div className="eyebrow">Colours</div>
                {d.colors.map((c, i) => (
                  <div key={i} className="flex items-center gap-2">
                    {tick(`color${i}`, <span className="sr-only">Keep {c.name}</span>)}
                    <span className="size-6 shrink-0 rounded-[6px] ring-1 ring-line-strong" style={{ background: c.light }} aria-hidden />
                    <span className="size-6 shrink-0 rounded-[6px] ring-1 ring-line-strong" style={{ background: c.dark }} aria-hidden />
                    <span className="text-[13px] text-fg">{c.name}</span>
                    <span className="text-[12px] text-fg-3">{c.role}</span>
                    <span className="ml-auto font-mono text-[12px] text-fg-2">{c.light} / {c.dark}</span>
                  </div>
                ))}
                <p className="text-[12px] text-fg-3">Edit roles and values after saving, under Colours.</p>
              </section>
            )}

            {d.fonts.length > 0 && (
              <section className="space-y-2">
                <div className="eyebrow">Fonts</div>
                {d.fonts.map((f, i) => (
                  <div key={i}>{tick(`font${i}`, <span>{f.name} <span className="text-fg-3">· {f.use}</span></span>)}</div>
                ))}
              </section>
            )}

            {s.palette.length > 0 && (
              <Field label="All colours found in the CSS">
                {() => (
                  <div className="flex flex-wrap gap-1.5">
                    {s.palette.map((p) => (
                      <span key={p.hex} title={`${p.hex} · used ${p.count}×${p.var ? ` · --${p.var}` : ""}`} className="inline-flex items-center gap-1 rounded-full border border-line px-1.5 py-0.5 font-mono text-[11px] text-fg-2">
                        <span className="size-3 rounded-full ring-1 ring-line-strong" style={{ background: p.hex }} aria-hidden />
                        {p.hex}
                      </span>
                    ))}
                  </div>
                )}
              </Field>
            )}
          </div>
        )}
      </Drawer>
    </>
  );
}
