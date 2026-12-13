"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import { Button, IconButton } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { NetworkMatch, NetworkSummary } from "@/lib/types-brand";
import { NetworkImport } from "./NetworkImport";
import { Panel } from "./shared";

export function ImportTab({ network, matches }: { network: NetworkSummary; matches: NetworkMatch[] }) {
  return (
    <div className="space-y-5">
      <NetworkImport summary={network} matches={matches} />
      <NotionImport />
    </div>
  );
}

const KINDS = [
  { key: "tags", label: "Signal tags" },
  { key: "signals", label: "Signals" },
  { key: "posts", label: "Posts" },
  { key: "assets", label: "Pages and assets" },
] as const;
type Kind = (typeof KINDS)[number]["key"];

type Inspected = {
  id: string;
  title: string;
  properties: { name: string; type: string }[];
  kind: Kind;
  mapping: Record<Kind, Record<string, string>>;
  fields: Record<Kind, { key: string; label: string }[]>;
};
type Source = { url: string; info: Inspected | null; kind: Kind; mapping: Record<string, string>; busy: boolean; error: NoticeError | null };

const blank = (): Source => ({ url: "", info: null, kind: "signals", mapping: {}, busy: false, error: null });

function NotionImport() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [sources, setSources] = useState<Source[]>([blank()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [result, setResult] = useState<Record<string, number> | null>(null);

  const update = (i: number, patch: Partial<Source>) => setSources((xs) => xs.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const inspect = async (i: number) => {
    update(i, { busy: true, error: null });
    try {
      const info = await wg<Inspected>("import/notion/inspect", { body: { token, url: sources[i].url } });
      update(i, { info, kind: info.kind, mapping: info.mapping[info.kind] ?? {}, busy: false });
    } catch (e) {
      update(i, { busy: false, error: toNotice(e) });
    }
  };

  const ready = sources.filter((s) => s.info);

  const run = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await wg<Record<string, number>>("import/notion", {
        body: { token, sources: ready.map((s) => ({ url: s.url, kind: s.kind, mapping: s.mapping })) },
      });
      setResult(res ?? {});
      setToken("");
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={run}>
      <Panel title="Import from Notion" hint="Bring in tags, signals, posts or pages from any Notion database. Read-only; the token is used once and not stored.">
        <div className="space-y-5">
          <Field label="Notion integration token" hint="Create an internal integration at notion.so/my-integrations, then share each database with it.">
            {(id) => <Input id={id} type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} placeholder="secret_… or ntn_…" required />}
          </Field>

          {sources.map((s, i) => (
            <div key={i} className="rounded-[12px] border border-line p-4">
              <div className="flex items-end gap-2">
                <Field label={`Database ${i + 1}`} className="min-w-0 flex-1">
                  {(id) => <Input id={id} value={s.url} onChange={(e) => update(i, { url: e.target.value, info: null })} placeholder="Paste the database link: https://www.notion.so/…" />}
                </Field>
                <Button onClick={() => inspect(i)} loading={s.busy} disabled={!token.trim() || !s.url.trim()} icon={<Search className="size-3.5" />}>
                  Read columns
                </Button>
                {sources.length > 1 && (
                  <IconButton label="Remove this database" onClick={() => setSources((xs) => xs.filter((_, j) => j !== i))}>
                    <Trash2 className="size-4" />
                  </IconButton>
                )}
              </div>
              <ApiNotice error={s.error} className="mt-3" />
              {s.info && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-[13px] font-[600] text-fg">{s.info.title}</span>
                    <Select aria-label="What this database holds" className="w-48" value={s.kind}
                      onChange={(e) => { const k = e.target.value as Kind; update(i, { kind: k, mapping: s.info!.mapping[k] ?? {} }); }}>
                      {KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
                    </Select>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {s.info.fields[s.kind].map((f) => (
                      <Field key={f.key} label={f.label}>
                        {(id) => (
                          <Select id={id} value={s.mapping[f.key] ?? ""} onChange={(e) => update(i, { mapping: { ...s.mapping, [f.key]: e.target.value } })}>
                            <option value="">Skip</option>
                            {s.info!.properties.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
                          </Select>
                        )}
                      </Field>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setSources((xs) => [...xs, blank()])}>
            Add another database
          </Button>
        </div>
        <ApiNotice error={error} className="mt-4" />
        {result && (
          <Notice tone="info" className="mt-4">
            <div className="font-[600] text-fg">Import finished</div>
            <div className="mt-1">{Object.entries(result).map(([k, v]) => `${v} ${k}`).join(" · ")}</div>
          </Notice>
        )}
        <div className="mt-5 flex justify-end">
          <Button type="submit" variant="primary" loading={busy} disabled={!token.trim() || ready.length === 0} icon={<Download className="size-4" />}>
            Import {ready.length > 1 ? `${ready.length} databases` : ""}
          </Button>
        </div>
      </Panel>
    </form>
  );
}
