"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Globe as Chrome, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiNotice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { CopyBox, Panel, StatusDot } from "./shared";

export type Device = { id: string; version: string | null; last_heartbeat_at: string | null; x_ok: boolean | null; linkedin_ok: boolean | null; luma_ok: boolean | null; created_at?: string };

export function BrowserTab({ devices, apiUrl }: { devices: Device[]; apiUrl: string }) {
  const router = useRouter();
  const [code, setCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const pair = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await wg<{ code: string }>("extension/pairing-code", { method: "POST" });
      setCode(res.code);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Panel
        title="Browser extension"
        hint="Lets Warmgraph search X and LinkedIn and read Luma events through your own signed-in Chrome."
        action={
          <span className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-2.5 py-1 text-[12px] font-[600] text-fg-2">
            <ShieldCheck className="size-3.5 text-ok" aria-hidden /> Read-only. It never posts, likes or follows.
          </span>
        }
      >
        <ol className="space-y-4 text-[13px]">
          <li>
            <div className="font-[600]">1. Install the extension</div>
            <p className="mt-0.5 text-fg-2">
              Open <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px]">chrome://extensions</code>, turn on Developer mode, choose <span className="font-[600]">Load unpacked</span> and pick the{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[12px]">extension/</code> folder.
            </p>
          </li>
          <li>
            <div className="font-[600]">2. Open it from the Chrome toolbar</div>
            <p className="mt-0.5 text-fg-2">Stay signed in to X, LinkedIn and Luma in that browser.</p>
          </li>
          <li>
            <div className="font-[600]">3. Paste the address and a pairing code</div>
            <div className="mt-2 space-y-2">
              <CopyBox value={apiUrl} label="Warmgraph address" />
              {code ? (
                <>
                  <CopyBox value={code} label="Pairing code" big />
                  <p className="text-[12px] text-fg-3">Use it once, soon. Make a new one any time.</p>
                </>
              ) : (
                <Button variant="primary" onClick={pair} loading={busy} icon={<Chrome className="size-4" />}>
                  Get a pairing code
                </Button>
              )}
            </div>
          </li>
        </ol>
        <ApiNotice error={error} className="mt-4" />
      </Panel>

      <Panel
        title="Paired browsers"
        hint="Each browser checks in every few minutes. Green means it can reach that site."
        action={
          <Button size="sm" variant="ghost" onClick={() => router.refresh()}>
            Refresh
          </Button>
        }
      >
        {!devices.length ? (
          <p className="text-[13px] text-fg-2">No browser paired yet. Follow the three steps above; it shows here within a minute.</p>
        ) : (
          <ul className="divide-y divide-line">
            {devices.map((d, i) => (
              <li key={d.id} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3 first:pt-0 last:pb-0">
                <Chrome className="size-4 text-fg-3" aria-hidden />
                <div className="min-w-0 flex-1">
                  <div className="text-[13.5px] font-[600]">Browser {i + 1}{d.version ? <span className="ml-1.5 text-[12px] font-[400] text-fg-3">v{d.version}</span> : null}</div>
                  <div className="text-[12px] text-fg-3">{d.last_heartbeat_at ? `Last seen ${timeAgo(d.last_heartbeat_at)}` : "Not seen yet"}</div>
                </div>
                <StatusDot ok={!!d.x_ok} label="X" />
                <StatusDot ok={!!d.linkedin_ok} label="LinkedIn" />
                <StatusDot ok={!!d.luma_ok} label="Luma" />
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
