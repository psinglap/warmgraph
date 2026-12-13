"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Toggle } from "@/components/ui/Toggle";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { humanCron, JOB_LABELS } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { Panel } from "./shared";

export function SchedulesTab({ schedules, timezone }: { schedules: Settings["schedules"]; timezone: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const digest = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg("digests/morning", { method: "POST" });
      toast("Morning digest sent");
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Panel
      title="Schedules"
      hint={`What Warmgraph does on its own, and when. Times are in ${timezone.replace(/_/g, " ")}.`}
      action={
        <Button size="sm" onClick={digest} loading={busy} icon={<Send className="size-3.5" />}>
          Send morning digest now
        </Button>
      }
    >
      <ApiNotice error={error} className="mb-4" />
      {!schedules.length ? (
        <p className="text-[13px] text-fg-2">No schedules yet. They are created with the workspace.</p>
      ) : (
        <ul className="divide-y divide-line">
          {schedules.map((s) => (
            <ScheduleRow key={s.job} schedule={s} />
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ScheduleRow({ schedule }: { schedule: Settings["schedules"][number] }) {
  const router = useRouter();
  const toast = useToast();
  const [enabled, setEnabled] = useState(schedule.enabled);
  const [editing, setEditing] = useState(false);
  const [cron, setCron] = useState(schedule.cron);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const meta = JOB_LABELS[schedule.job] ?? { label: schedule.job.replace(/_/g, " "), hint: "" };

  const save = async (next: { cron: string; enabled: boolean }, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      await wg("settings/schedules", { method: "PUT", body: { job: schedule.job, ...next } });
      toast(msg);
      setEditing(false);
      router.refresh();
      return true;
    } catch (e) {
      setError(toNotice(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="py-3.5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-[600]">{meta.label}</div>
          <p className="text-[12.5px] text-fg-2">{meta.hint}</p>
        </div>
        {!editing && (
          <button type="button" onClick={() => setEditing(true)} className="rounded-[8px] px-2 py-1 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg" title="Change time">
            {humanCron(schedule.cron)}
          </button>
        )}
        <Toggle
          checked={enabled}
          label={`${meta.label} ${enabled ? "on" : "off"}`}
          disabled={busy}
          onChange={async (v) => {
            setEnabled(v);
            const ok = await save({ cron: schedule.cron, enabled: v }, `${meta.label} ${v ? "turned on" : "paused"}`);
            if (!ok) setEnabled(!v);
          }}
        />
      </div>
      {editing && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save({ cron: cron.trim(), enabled }, "Schedule saved");
          }}
        >
          <Input aria-label={`${meta.label} schedule (cron)`} value={cron} onChange={(e) => setCron(e.target.value)} className="max-w-[200px] font-mono" />
          <span className="text-[12.5px] text-fg-3">{humanCron(cron) !== cron ? humanCron(cron) : "minute hour day month weekday"}</span>
          <span className="flex-1" />
          <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setCron(schedule.cron); setError(null); }}>
            Cancel
          </Button>
          <Button size="sm" type="submit" variant="primary" loading={busy} disabled={!cron.trim()}>
            Save
          </Button>
        </form>
      )}
      <ApiNotice error={error} className="mt-2" />
    </li>
  );
}
