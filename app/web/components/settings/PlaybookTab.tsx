"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { PLATFORM_ORDER, platformLabel } from "@/lib/platforms";
import type { PlaybookRule } from "@/lib/types";

const SECTIONS: { key: string; label: string; hint: string }[] = [
  { key: "ground", label: "Ground rules", hint: "Voice and the lines we never cross" },
  { key: "facts", label: "Facts", hint: "How claims are checked" },
  { key: "post_elements", label: "Post elements", hint: "What every post includes" },
  { key: "hook", label: "Hooks", hint: "How posts open" },
  { key: "proof", label: "Proof", hint: "Numbers, links and evidence" },
  { key: "images", label: "Images", hint: "Visual style" },
  { key: "platform_format", label: "Platform format", hint: "Per-platform shape and length" },
  { key: "mentions", label: "Mentions", hint: "Who and how we tag" },
  { key: "scheduling", label: "Scheduling", hint: "When posts go out" },
  { key: "replies", label: "Replies", hint: "How we answer conversations" },
];

type Draft = { id?: string; section: string; platform: string; rule: string; good_example: string; bad_example: string; active: boolean };

const blank: Draft = { section: "ground", platform: "", rule: "", good_example: "", bad_example: "", active: true };

export function PlaybookTab({ rules }: { rules: PlaybookRule[] }) {
  const [editing, setEditing] = useState<Draft | null>(null);
  const sections = SECTIONS.filter((s) => rules.some((r) => r.section === s.key));
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-[13px] text-fg-2">The rules Warmgraph follows when it writes. Every draft, reply and post is checked against them.</p>
        <Button variant="primary" icon={<Plus className="size-4" />} onClick={() => setEditing({ ...blank })}>
          Add rule
        </Button>
      </div>
      {!rules.length ? (
        <div className="card">
          <EmptyState title="No rules yet">Add your first rule, like “Never claim features we haven&apos;t shipped.”</EmptyState>
        </div>
      ) : (
        <div className="space-y-5">
          {sections.map((s) => (
            <section key={s.key} className="card">
              <div className="flex items-baseline gap-2 border-b border-line px-5 py-3">
                <h2 className="text-[14px] font-[650]">{s.label}</h2>
                <span className="text-[12px] text-fg-3">{s.hint}</span>
              </div>
              <ul className="divide-y divide-line">
                {rules
                  .filter((r) => r.section === s.key)
                  .map((r) => (
                    <li key={r.id} className={cn("group flex items-start gap-3 px-5 py-3", !r.active && "opacity-55")}>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] text-fg">{r.rule}</p>
                        {(r.good_example || r.bad_example) && (
                          <div className="mt-1.5 space-y-0.5 text-[12px]">
                            {r.good_example && (
                              <p className="text-fg-2">
                                <span className="font-[650] text-ok">Do: </span>
                                {r.good_example}
                              </p>
                            )}
                            {r.bad_example && (
                              <p className="text-fg-2">
                                <span className="font-[650] text-crit">Don&apos;t: </span>
                                {r.bad_example}
                              </p>
                            )}
                          </div>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {r.platform && <Chip tone="outline">{platformLabel(r.platform)}</Chip>}
                          {!r.active && <Chip>Paused</Chip>}
                          {r.origin === "feedback" && <Chip tone="lift">Learned from feedback</Chip>}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Edit rule"
                        icon={<Pencil className="size-3.5" />}
                        onClick={() =>
                          setEditing({
                            id: r.id,
                            section: r.section,
                            platform: r.platform ?? "",
                            rule: r.rule,
                            good_example: r.good_example ?? "",
                            bad_example: r.bad_example ?? "",
                            active: r.active,
                          })
                        }
                      >
                        Edit
                      </Button>
                    </li>
                  ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {editing && <RuleDrawer draft={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RuleDrawer({ draft, onClose }: { draft: Draft; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState<Draft>(draft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  const save = async () => {
    setBusy(true);
    setError(null);
    const body = { section: d.section, platform: d.platform || null, rule: d.rule, good_example: d.good_example || null, bad_example: d.bad_example || null, active: d.active };
    try {
      if (d.id) await wg(`playbook/${d.id}`, { method: "PUT", body });
      else await wg("playbook", { body });
      toast(d.id ? "Rule saved" : "Rule added");
      router.refresh();
      onClose();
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
      eyebrow="Playbook"
      title={d.id ? "Edit rule" : "New rule"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!d.rule.trim()}>
            {d.id ? "Save rule" : "Add rule"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Section">
            {(id) => (
              <Select id={id} value={d.section} onChange={(e) => set("section", e.target.value)} disabled={!!d.id}>
                {SECTIONS.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Platform" hint="Leave as “All platforms” unless it only applies to one.">
            {(id) => (
              <Select id={id} value={d.platform} onChange={(e) => set("platform", e.target.value)} disabled={!!d.id}>
                <option value="">All platforms</option>
                {PLATFORM_ORDER.map((p) => (
                  <option key={p} value={p}>
                    {platformLabel(p)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Rule">{(id) => <Textarea id={id} rows={3} value={d.rule} onChange={(e) => set("rule", e.target.value)} placeholder="Never claim features we haven't shipped." />}</Field>
        <Field label="Good example (optional)">{(id) => <Textarea id={id} rows={2} value={d.good_example} onChange={(e) => set("good_example", e.target.value)} />}</Field>
        <Field label="Bad example (optional)">{(id) => <Textarea id={id} rows={2} value={d.bad_example} onChange={(e) => set("bad_example", e.target.value)} />}</Field>
        <Toggle checked={d.active} onChange={(v) => set("active", v)} label="Active" showLabel />
        {d.id && <p className="text-[12px] text-fg-3">Section and platform are fixed once a rule exists. Add a new rule to cover a different one.</p>}
        <ApiNotice error={error} />
      </div>
    </Drawer>
  );
}
