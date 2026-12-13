"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { KeyRound, Plus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate, timeAgo } from "@/lib/format";
import type { ApiKey } from "@/lib/types";
import { CopyBox, Panel } from "./shared";

const SCOPES = [
  { key: "read", label: "Read", hint: "See signals, accounts, posts and the map" },
  { key: "draft", label: "Draft", hint: "Save drafts, replies and posts for review" },
  { key: "publish", label: "Publish", hint: "Send and publish, subject to Approvals" },
];

export function ApiTab({ keys, backendPath }: { keys: ApiKey[]; backendPath: string }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("Claude Code");
  const [scopes, setScopes] = useState<string[]>(["read", "draft"]);
  const [created, setCreated] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const live = keys.filter((k) => !k.revoked_at);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("create");
    setError(null);
    try {
      const res = await wg<{ id: string; key: string }>("api-keys", { body: { name, scopes } });
      setCreated(res.key);
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const revoke = async (k: ApiKey) => {
    if (!confirm(`Revoke “${k.name}”? Anything using it stops working.`)) return;
    setBusy(k.id);
    setError(null);
    try {
      await wg(`api-keys/${k.id}`, { method: "DELETE" });
      toast("Key revoked");
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const snippet = `claude mcp add warmgraph -e WARMGRAPH_API_KEY=${created ?? "<key>"} -- uv --directory ${backendPath.includes(" ") ? `"${backendPath}"` : backendPath} run python -m warmgraph.mcp_server`;

  return (
    <div className="space-y-5">
      <Panel title="Use Warmgraph from Claude" hint="Create a key, then add Warmgraph as an MCP server. Your Claude can read signals and accounts and save drafts here for you to review.">
        <ol className="space-y-4 text-[13px]">
          <li>
            <div className="mb-2 font-[600]">1. Create a key</div>
            <form onSubmit={create} className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input aria-label="Key name" value={name} onChange={(e) => setName(e.target.value)} required className="max-w-xs" />
                <Button type="submit" variant="primary" loading={busy === "create"} disabled={!scopes.length || !name.trim()} icon={<Plus className="size-4" />}>
                  Create key
                </Button>
              </div>
              <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
                <legend className="sr-only">Scopes</legend>
                {SCOPES.map((s) => (
                  <label key={s.key} className="inline-flex items-start gap-2 text-[12.5px]" title={s.hint}>
                    <input
                      type="checkbox"
                      className="mt-0.5 accent-[var(--main)]"
                      checked={scopes.includes(s.key)}
                      onChange={(e) => setScopes((xs) => (e.target.checked ? [...xs, s.key] : xs.filter((x) => x !== s.key)))}
                    />
                    <span>
                      <span className="font-[600]">{s.label}</span> <span className="text-fg-3">· {s.hint}</span>
                    </span>
                  </label>
                ))}
              </fieldset>
            </form>
            {created && (
              <div className="mt-3 space-y-2">
                <Notice tone="warn">Copy this key now. It won&apos;t be shown again.</Notice>
                <CopyBox value={created} label="API key" />
              </div>
            )}
          </li>
          <li>
            <div className="mb-2 font-[600]">2. Add it to Claude Code</div>
            <CopyBox value={snippet} label="Claude Code command" />
            <p className="mt-1.5 text-[12px] text-fg-3">Then switch “Who writes drafts” to My Claude in the AI tab if you want Claude to do all the writing.</p>
          </li>
        </ol>
        <ApiNotice error={error} className="mt-4" />
      </Panel>

      <Panel title="Keys" hint="Revoke any key you no longer use.">
        {!live.length ? (
          <p className="text-[13px] text-fg-2">No keys yet. Create one above to connect Claude or a script.</p>
        ) : (
          <ul className="divide-y divide-line">
            {live.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                <KeyRound className="size-4 text-fg-3" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-[600]">{k.name}</div>
                  <div className="text-[12px] text-fg-3">
                    Created {fmtDate(k.created_at)} · {k.last_used_at ? `last used ${timeAgo(k.last_used_at)}` : "never used"}
                  </div>
                </div>
                <div className="flex gap-1">
                  {k.scopes.map((s) => (
                    <Chip key={s} tone="outline">
                      {s}
                    </Chip>
                  ))}
                </div>
                <Button size="sm" variant="danger" onClick={() => revoke(k)} loading={busy === k.id}>
                  Revoke
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
