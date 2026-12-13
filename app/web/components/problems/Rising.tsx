"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, RefreshCw, TrendingUp, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { ApiNotice } from "@/components/ui/Notice";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import type { Candidate } from "@/lib/types-market";

/** "Rising from live signals": tags no page covers yet, with enough recent signals or a sharp week-over-week rise. */
export function Rising({ candidates, checkedAt }: { candidates: Candidate[]; checkedAt: string | null }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);

  const act = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const check = () =>
    act("check", async () => {
      const r = await wg<{ new: number; refreshed: number }>("market/problems/detect", { body: {} });
      toast(r.new ? `${r.new} new ${r.new === 1 ? "problem" : "problems"} rising` : "Nothing new rising from live signals");
      router.refresh();
    });

  const add = (c: Candidate) =>
    act(c.id, async () => {
      const r = await wg<{ topic_id: string }>(`market/candidates/${c.id}/add`, { body: {} });
      toast(`Added “${c.name}” as a ${c.kind === "use_case" ? "use case" : "problem"}`);
      router.push(`/problems/${r.topic_id}`);
    });

  const dismiss = (c: Candidate) =>
    act(c.id, async () => {
      await wg(`market/candidates/${c.id}/dismiss`, { body: {} });
      toast(`Dismissed “${c.name}”`);
      router.refresh();
    });

  if (!candidates.length) return null;                   // only shown when something is rising
  return (
    <Card>
      <CardHeader
        eyebrow="Rising from live signals"
        title={candidates.length ? `${candidates.length} possible ${candidates.length === 1 ? "problem" : "problems"} people are raising now` : "Nothing new rising right now"}
        hint={
          candidates.length
            ? "Live signals from the last 14 days that no problem or use case covers yet. Add one to give it a page, proof and drafts."
            : `Checked daily from the last 14 days of live signals${checkedAt ? ` · last change ${timeAgo(checkedAt)}` : ""}. A tag with 3 or more signals, or a sharp rise this week, shows up here.`
        }
        action={
          <Button size="sm" variant="ghost" icon={<RefreshCw className="size-3.5" />} loading={busy === "check"} onClick={check}>
            Check now
          </Button>
        }
      />
      <ApiNotice error={error} className="mx-5 mb-3" />
      {candidates.length > 0 && (
        <ul className="divide-y divide-line border-t border-line">
          {candidates.map((c) => (
            <li key={c.id} className="grid gap-3 px-5 py-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-start">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-[650] text-fg">{c.name}</span>
                  <Chip tone={c.reason?.startsWith("Rising") ? "lift" : "neutral"}>
                    {c.reason?.startsWith("Rising") && <TrendingUp className="mr-1 inline size-3" aria-hidden />}
                    {c.reason}
                  </Chip>
                  {c.kind === "use_case" && <Chip tone="outline">Use case</Chip>}
                </div>
                {c.phrases.length > 0 && <div className="mt-1 text-[12px] text-fg-3">Matched: {c.phrases.slice(0, 6).join(", ")}</div>}
                {c.examples.length > 0 && (
                  <ul className="mt-1.5 space-y-0.5">
                    {c.examples.slice(0, 3).map((e) => (
                      <li key={e.id} className="flex min-w-0 items-center gap-2 text-[12.5px]">
                        <PlatformDot platform={e.platform} />
                        <a href={e.url} target="_blank" rel="noopener noreferrer" className="truncate text-fg-2 hover:text-fg hover:underline">
                          {e.title}
                        </a>
                        <span className="shrink-0 text-[11.5px] text-fg-3">{timeAgo(e.found_at)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="primary" icon={<Plus className="size-3.5" />} loading={busy === c.id} onClick={() => add(c)}>
                  Add as {c.kind === "use_case" ? "use case" : "problem"}
                </Button>
                <Button size="sm" variant="ghost" icon={<X className="size-3.5" />} disabled={busy === c.id} onClick={() => dismiss(c)}>
                  Dismiss
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
