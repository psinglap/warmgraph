"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import type { Settings } from "@/lib/types";
import { Panel } from "./shared";

const ACTIONS = [
  { key: "publish_post", label: "Publish a post" },
  { key: "schedule_post", label: "Schedule a post" },
  { key: "send_email", label: "Send an email" },
  { key: "post_reply", label: "Post a reply" },
];

export function ApprovalsTab({ approvals }: { approvals: Settings["approvals"] }) {
  return (
    <Panel title="Approvals" hint="When your Claude or a script asks Warmgraph to do something through MCP, should a person click first? In the app, you always click.">
      <ul className="divide-y divide-line">
        {ACTIONS.map((a) => (
          <ApprovalRow key={a.key} action={a} initial={approvals.find((x) => x.action === a.key)?.auto_approve ?? false} />
        ))}
      </ul>
    </Panel>
  );
}

function ApprovalRow({ action, initial }: { action: { key: string; label: string }; initial: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [on, setOn] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const change = async (v: boolean) => {
    setOn(v);
    setBusy(true);
    setError(null);
    try {
      await wg("settings/approvals", { method: "PUT", body: { action: action.key, auto_approve: v } });
      toast(v ? `${action.label}: runs automatically from MCP` : `${action.label}: needs a click`);
      router.refresh();
    } catch (e) {
      setOn(!v);
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-[600]">{action.label}</div>
          <p className="text-[12.5px] text-fg-2">{on ? "Runs automatically from MCP" : "Needs a click in Warmgraph"}</p>
        </div>
        <Toggle checked={on} onChange={change} disabled={busy} label={`Auto-approve: ${action.label}`} />
      </div>
      <ApiNotice error={error} className="mt-2" />
    </li>
  );
}
