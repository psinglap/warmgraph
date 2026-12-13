"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { errorText, wg } from "@/lib/client";

export function RunNowButton() {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const router = useRouter();
  const run = async () => {
    setBusy(true);
    try {
      await wg("signals/run", { method: "POST" });
      toast("Scan started. New conversations appear in a few minutes.");
      setTimeout(() => router.refresh(), 4000);
    } catch (e) {
      toast(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button onClick={run} loading={busy} icon={!busy && <Play className="size-3.5" />}>
      Run now
    </Button>
  );
}
