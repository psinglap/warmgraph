"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BookOpen, ChevronDown, Plus, Sparkles, UserRound } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { platformColor } from "@/lib/platforms";
import type { ChannelDashboard, PlatformCard, PublishMethod } from "@/lib/types-content";
import { CARD_LABEL, METHOD_HINT, METHOD_LABEL } from "../util";

export function ChannelHeader({ dash, onNew, onWrite }: { dash: ChannelDashboard; onNew: () => void; onWrite: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [c, setC] = useState<Pick<PlatformCard, "card" | "enabled" | "publish_method">>(dash.card);
  const [error, setError] = useState<NoticeError | null>(null);
  const [showRules, setShowRules] = useState(false);
  const label = CARD_LABEL[c.card] ?? dash.card.label;
  const dot = c.card === "docs" ? "var(--d-hire)" : platformColor(dash.card.platform);

  const save = async (body: Partial<Pick<PlatformCard, "enabled" | "publish_method">>, msg: string) => {
    setError(null);
    const prev = c;
    setC({ ...c, ...body });
    try {
      const next = await wg<PlatformCard>(`hub/platforms/${c.card}`, { method: "PATCH", body });
      setC(next);
      toast(msg);
      router.refresh();
    } catch (e) {
      setC(prev);
      setError(toNotice(e));
    }
  };

  return (
    <header className="mb-5">
      <div className="mb-1.5 text-[12px] text-fg-3">
        <Link href="/content" className="font-[600] hover:text-fg-2">
          Content
        </Link>{" "}
        / {label}
      </div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 text-[22px] font-[700] tracking-[-0.01em] text-fg">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: dot }} aria-hidden />
            {label}
            {!c.enabled && <Chip tone="outline">Off</Chip>}
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[12.5px] text-fg-2">
            <label className="inline-flex items-center gap-1.5">
              <span className="text-fg-3">Goes out</span>
              <Select
                aria-label="Publishing method"
                value={c.publish_method}
                onChange={(e) => save({ publish_method: e.target.value as PublishMethod }, "Publishing method saved")}
                className="h-7 w-[118px] text-[12.5px]"
              >
                {(Object.keys(METHOD_LABEL) as PublishMethod[]).map((m) => (
                  <option key={m} value={m}>
                    {METHOD_LABEL[m]}
                  </option>
                ))}
              </Select>
            </label>
            <span className="text-fg-3">{METHOD_HINT[c.publish_method]}</span>
            <span className="inline-flex items-center gap-1.5">
              <UserRound className="size-3.5 text-fg-3" aria-hidden />
              {dash.identities.length ? (
                dash.identities.map((i) => (
                  <span key={i.id} className="font-[600] text-fg" title={i.auto_publish ? "Posts automatically once approved" : undefined}>
                    {i.display_name ?? i.handle}
                    {i.display_name && i.handle !== i.display_name && <span className="font-[400] text-fg-3"> {i.handle}</span>}
                  </span>
                ))
              ) : c.card === "blog" || c.card === "docs" ? (
                <span className="text-fg-3">Your website</span>
              ) : (
                <Link href="/settings?tab=connections" className="text-fg-3 underline underline-offset-2 hover:text-fg-2">
                  No account connected
                </Link>
              )}
            </span>
            <button type="button" onClick={() => setShowRules(!showRules)} aria-expanded={showRules} className="inline-flex items-center gap-1 font-[600] text-fg-2 hover:text-fg">
              <BookOpen className="size-3.5" aria-hidden /> Format rules ({dash.rules.length})
              <ChevronDown className={cn("size-3.5 transition-transform", showRules && "rotate-180")} aria-hidden />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Toggle checked={c.enabled} onChange={(v) => save({ enabled: v }, v ? "Channel on" : "Channel off")} label="Use this channel" showLabel className="mr-2" />
          <Button onClick={onWrite} icon={<Sparkles className="size-3.5" />}>
            Write with AI
          </Button>
          <Button variant="primary" onClick={onNew} icon={<Plus className="size-4" />}>
            New post
          </Button>
        </div>
      </div>
      {showRules && (
        <div className="mt-3 rounded-[12px] border border-line bg-surface-2 px-4 py-3">
          {dash.rules.length ? (
            <ul className="list-disc space-y-1 pl-4 text-[12.5px] text-fg-2">
              {dash.rules.map((r) => (
                <li key={r.id}>{r.rule}</li>
              ))}
            </ul>
          ) : (
            <p className="text-[12.5px] text-fg-3">No format rules for {label} yet.</p>
          )}
          <Link href="/settings?tab=playbook" className="mt-2 inline-block text-[12px] font-[600] text-fg-2 underline underline-offset-2 hover:text-fg">
            Edit in Settings → Playbook
          </Link>
        </div>
      )}
      <ApiNotice error={error} className="mt-3" />
    </header>
  );
}
