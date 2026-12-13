"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Radio } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";

type Result = { checked: number; people: number; accounts_created: number; accounts_matched: number; rate_limited: string[] };

/** Looks up who wrote the kept signals (free public GitHub, dev.to and Stack Overflow profiles) and files their companies. */
export function FindFromSignals() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await wg<Result>("accounts/link-signal-authors?limit=50", { method: "POST" });
      const parts = [
        r.people ? `${r.people} people found` : "No new people",
        r.accounts_created ? `${r.accounts_created} new companies` : null,
        r.accounts_matched ? `${r.accounts_matched} matched to companies you have` : null,
        r.rate_limited.length ? `${r.rate_limited.join(", ")} hit its limit, the rest follow on the next run` : null,
      ].filter(Boolean);
      toast(r.checked ? parts.join(" · ") : "Every signal's author is already linked");
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <Button onClick={run} loading={busy} icon={<Radio className="size-3.5" />} title="Look up who wrote each signal and add their company">
        Find from signals
      </Button>
      <ApiNotice error={error} className="max-w-sm" />
    </div>
  );
}
