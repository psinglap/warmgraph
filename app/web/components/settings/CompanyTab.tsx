"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { ChipInput } from "@/components/ui/ChipInput";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { Settings } from "@/lib/types";
import type { Profile } from "@/lib/types-brand";
import { Panel } from "./shared";

const PRODUCT_TYPES = [
  { key: "dev_infra", label: "Developer infrastructure / open source" },
  { key: "b2b_saas", label: "B2B SaaS" },
  { key: "data_ai", label: "Data or AI platform" },
  { key: "fintech_regulated", label: "Fintech or regulated" },
  { key: "hardware_iot", label: "Hardware or IoT" },
  { key: "consumer", label: "Consumer" },
];

const toLines = (v: string[]) => v.join("\n");
const fromLines = (v: string) => v.split("\n").map((s) => s.trim()).filter(Boolean);

type Line = { topic: string; text: string };

export function CompanyTab({ settings, profile }: { settings: Settings; profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(settings.name);
  const [timezone, setTimezone] = useState(settings.timezone);
  const init = useMemo(
    () => ({
      product_name: profile.product_name ?? "",
      one_liner: profile.one_liner ?? "",
      category: profile.category ?? "",
      product_type: profile.product_type ?? "",
      open_source_relation: profile.open_source_relation ?? "",
      voice: profile.voice ?? "",
      strong_today: toLines(profile.strong_today),
      missing: toLines(profile.missing),
      own_benchmarks: toLines(profile.own_benchmarks),
      own_repos: toLines(profile.own_repos),
    }),
    [profile],
  );
  const [f, setF] = useState(init);
  const [regions, setRegions] = useState<string[]>(profile.regions ?? []);
  const [lines, setLines] = useState<Line[]>(profile.standard_lines.map(({ topic, text }) => ({ topic, text })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const zones = useMemo(() => {
    let list: string[] = [];
    try {
      list = (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
    } catch {
      list = [];
    }
    return list.includes(settings.timezone) ? list : [settings.timezone, ...list];
  }, [settings.timezone]);

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));

  const linesInit = JSON.stringify(profile.standard_lines.map(({ topic, text }) => ({ topic, text })));
  const dirty =
    name !== settings.name ||
    timezone !== settings.timezone ||
    JSON.stringify(f) !== JSON.stringify(init) ||
    JSON.stringify(regions) !== JSON.stringify(profile.regions ?? []) ||
    JSON.stringify(lines) !== linesInit;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (name !== settings.name || timezone !== settings.timezone) {
        await wg("settings", { method: "PATCH", body: { name, timezone } });
      }
      await wg("profile", {
        method: "PUT",
        body: {
          product_name: f.product_name,
          one_liner: f.one_liner,
          category: f.category,
          product_type: f.product_type,
          open_source_relation: f.open_source_relation,
          voice: f.voice,
          strong_today: fromLines(f.strong_today),
          missing: fromLines(f.missing),
          own_benchmarks: fromLines(f.own_benchmarks),
          own_repos: fromLines(f.own_repos),
          regions,
          standard_lines: lines.filter((l) => l.topic.trim() && l.text.trim()),
        },
      });
      toast("Company profile saved");
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-5">
      <Panel title="Workspace">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Workspace name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} required />}</Field>
          <Field label="Website" hint="Set when the workspace was created.">
            {(id) => <Input id={id} value={settings.website_url ?? ""} readOnly disabled />}
          </Field>
          <Field label="Timezone" hint="Schedules run in this timezone.">
            {(id) => (
              <Select id={id} value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, " ")}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </Panel>

      <Panel title="Company profile" hint="Every draft, reply, post and brief reads this first. Keep it plain, current and true. Changes apply at once.">
        <div className="grid gap-5 md:grid-cols-2">
          <Field label="Product name" hint="Exactly as it should be written.">
            {(id) => <Input id={id} value={f.product_name} onChange={set("product_name")} />}
          </Field>
          <Field label="Product type" hint="Picks which sources the other tools search.">
            {(id) => (
              <Select id={id} value={f.product_type} onChange={set("product_type")}>
                <option value="">Not set</option>
                {PRODUCT_TYPES.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="What it does, in one line" className="md:col-span-2">
            {(id) => <Textarea id={id} rows={2} className="min-h-0" value={f.one_liner} onChange={set("one_liner")} />}
          </Field>
          <Field label="Category" hint="How a buyer would describe what you sell, in one line.">
            {(id) => <Input id={id} value={f.category} onChange={set("category")} />}
          </Field>
          <Field label="Relationship to open source" hint="If any, and how to name it in copy.">
            {(id) => <Input id={id} value={f.open_source_relation} onChange={set("open_source_relation")} placeholder="Leave empty if none" />}
          </Field>
          <Field label="What it does well today" hint="One per line, each with a source link." className="md:col-span-2">
            {(id) => <Textarea id={id} rows={4} value={f.strong_today} onChange={set("strong_today")} />}
          </Field>
          <Field label="What it can't do yet" hint="One per line. Drafts never claim these." className="md:col-span-2">
            {(id) => <Textarea id={id} rows={3} value={f.missing} onChange={set("missing")} />}
          </Field>
          <Field label="Own benchmarks" hint="One link per line.">
            {(id) => <Textarea id={id} rows={3} value={f.own_benchmarks} onChange={set("own_benchmarks")} placeholder="https://…" />}
          </Field>
          <Field label="Own repos" hint="One link per line.">
            {(id) => <Textarea id={id} rows={3} value={f.own_repos} onChange={set("own_repos")} placeholder="https://github.com/…" />}
          </Field>
          <Field label="Target regions" hint="Press Enter after each one." className="md:col-span-2">
            {(id) => <ChipInput id={id} value={regions} onChange={setRegions} placeholder="Add a region" />}
          </Field>
          <Field label="Voice" hint="One line on how the company sounds. Examples go in Settings → Brand." className="md:col-span-2">
            {(id) => <Input id={id} value={f.voice} onChange={set("voice")} />}
          </Field>
        </div>

        <div className="mt-6">
          <div className="text-[12.5px] font-[600] text-fg">Standard lines</div>
          <p className="mt-0.5 text-[12px] text-fg-3">Facts that are easy to get wrong (hosting, licence, pricing). Used word for word everywhere.</p>
          <div className="mt-3 space-y-2">
            {lines.length === 0 && <p className="text-[13px] text-fg-2">No standard lines yet.</p>}
            {lines.map((l, i) => (
              <div key={i} className="grid gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]">
                <Input aria-label="Topic" placeholder="Topic" value={l.topic} onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, topic: e.target.value } : x)))} />
                <Input aria-label="Line" placeholder="The exact sentence" value={l.text} onChange={(e) => setLines((xs) => xs.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />
                <IconButton label="Remove line" onClick={() => setLines((xs) => xs.filter((_, j) => j !== i))}>
                  <Trash2 className="size-4" />
                </IconButton>
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setLines((xs) => [...xs, { topic: "", text: "" }])}>
              Add a line
            </Button>
          </div>
        </div>

        <ApiNotice error={error} className="mt-5" />
        <div className="mt-6 flex justify-end">
          <Button type="submit" variant="primary" loading={busy} disabled={!dirty}>
            Save changes
          </Button>
        </div>
      </Panel>
    </form>
  );
}
