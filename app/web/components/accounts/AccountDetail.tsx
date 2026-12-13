"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Globe, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Select } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { STAGES } from "@/lib/platforms";
import type { AccountDetail } from "@/lib/types";
import type { CompanySignal } from "@/lib/types-companies";
import { SourceChip } from "./companyBits";
import { SignalsTimeline } from "./SignalsTimeline";
import { Composer } from "./Composer";
import { People } from "./People";
import { Timeline } from "./Timeline";
import { KitLinks, WarmPaths } from "./WarmPaths";
import type { NetworkPerson } from "@/lib/types-brand";

export function AccountDetailView({ account: a }: { account: AccountDetail }) {
  const router = useRouter();
  const toast = useToast();
  const [stage, setStage] = useState(a.stage);
  const [priority, setPriority] = useState(a.priority ? String(a.priority) : "");
  const [error, setError] = useState<NoticeError | null>(null);

  const patch = async (body: Record<string, unknown>, msg: string) => {
    setError(null);
    try {
      await wg(`accounts/${a.id}`, { method: "PATCH", body });
      toast(msg);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    }
  };

  return (
    <div>
      <Link href="/accounts" className="mb-4 inline-flex items-center gap-1 text-[12.5px] font-[600] text-fg-3 hover:text-fg-2">
        <ArrowLeft className="size-3.5" aria-hidden /> Companies
      </Link>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-[22px] font-[700] tracking-[-0.01em]">
            {a.name} <SourceChip origin={a.origin} />
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-2">
            {a.domain && (
              <a href={`https://${a.domain}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-fg">
                <Globe className="size-3.5" aria-hidden /> {a.domain}
              </a>
            )}
            {a.industry && <span>{a.industry}</span>}
            {a.country && <span>{a.country}</span>}
            {a.last_touch_at && <span className="text-fg-3">Last touch {timeAgo(a.last_touch_at)}</span>}
          </div>
          {(a.problems?.length ?? 0) > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {a.problems!.map((p) => (
                <Link key={p.id} href={`/problems/${p.id}`}>
                  <Chip tone="lift">{p.name}</Chip>
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          <label className="sr-only" htmlFor="stage">
            Stage
          </label>
          <Select
            id="stage"
            className="w-36"
            value={stage}
            onChange={(e) => {
              const v = e.target.value as typeof stage;
              setStage(v);
              patch({ stage: v }, `Moved to ${STAGES.find((s) => s.key === v)?.label}`);
            }}
          >
            {STAGES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </Select>
          <label className="sr-only" htmlFor="priority">
            Priority
          </label>
          <Select
            id="priority"
            className="w-28"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value);
              if (e.target.value) patch({ priority: Number(e.target.value) }, "Priority saved");
            }}
          >
            {!priority && <option value="">Priority</option>}
            <option value="1">P1</option>
            <option value="2">P2</option>
            <option value="3">P3</option>
          </Select>
        </div>
      </header>
      <ApiNotice error={error} className="mb-4" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-5">
          <Brief account={a} />
          <CompanyProfile account={a} />
          <SignalsTimeline name={a.name} signals={a.signals as unknown as CompanySignal[]} />
          <People accountId={a.id} accountName={a.name} people={a.people} />
          <Timeline accountId={a.id} items={a.timeline} />
        </div>
        <div className="space-y-5">
          <Composer account={a} />
          <WarmPaths people={(a.warm_paths as NetworkPerson[] | undefined) ?? []} />
          <KitLinks
            accountId={a.id}
            values={{ slide_url: a.slide_url as string | null, kit_url: a.kit_url as string | null, repo_url: a.repo_url as string | null, leader_note: a.leader_note as string | null }}
          />
        </div>
      </div>
    </div>
  );
}

function Brief({ account: a }: { account: AccountDetail }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [brief, setBrief] = useState<{ summary: string | null; next_step: string | null }>({ summary: a.ai_summary, next_step: a.next_step });

  const refresh = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await wg<{ summary: string; next_step: string }>(`accounts/${a.id}/brief`, { method: "POST" });
      setBrief(r);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader
        eyebrow="Brief"
        title="Where things stand"
        action={
          <Button size="sm" variant="ghost" onClick={refresh} loading={busy} icon={<RefreshCw className="size-3.5" />}>
            Refresh brief
          </Button>
        }
      />
      <div className="space-y-3 px-5 pb-5">
        {brief.summary ? (
          <p className="text-[13.5px] leading-relaxed text-fg">{brief.summary}</p>
        ) : (
          <p className="text-[13.5px] text-fg-2">
            {a.pitch ? a.pitch : "No brief yet. Refresh it to get a short summary from this account's signals and timeline."}
          </p>
        )}
        {brief.next_step && (
          <div className="flex items-start gap-2 rounded-[10px] bg-surface-2 px-3 py-2.5">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-lift" aria-hidden />
            <div>
              <div className="eyebrow">Next step</div>
              <div className="text-[13.5px] text-fg">{brief.next_step}</div>
            </div>
          </div>
        )}
        {a.stack_text && (
          <div className="text-[12.5px] text-fg-2">
            <span className="font-[600] text-fg">Stack: </span>
            {a.stack_text}
          </div>
        )}
        <ApiNotice error={error} />
      </div>
    </Card>
  );
}

type EnrichRow = { field: string; value: string; url: string | null; date: string | null; conf: "V" | "P" | "U" };
const CONF: Record<EnrichRow["conf"], string> = { V: "Verified, last 18 months", P: "Probable, older source", U: "Unconfirmed" };

/** Target-account profile from public sources: firmographics, stack, hiring and why now, each field with its source. */
function CompanyProfile({ account: a }: { account: AccountDetail }) {
  const str = (k: string) => (typeof a[k] === "string" && a[k] ? (a[k] as string) : null);
  const stack = (Array.isArray(a.tech_stack) ? a.tech_stack : []) as string[];
  const rows = (Array.isArray(a.enrichment) ? a.enrichment : []) as EnrichRow[];
  const src = (field: string) => rows.find((r) => r.field.toLowerCase().replace(/\s+/g, "_") === field);
  const facts: [string, string | null, string][] = [
    ["HQ", str("hq") ?? (a.country as string | null), "hq"],
    ["Employees", str("employee_range"), "employee_range"],
    ["Funding", [str("funding_stage"), str("last_round")].filter(Boolean).join(" · ") || null, "funding_stage"],
    ["Moving off", str("moving_off"), "moving_off"],
    ["Hiring", str("hiring_note"), "hiring_note"],
  ];
  const shown = facts.filter(([, v]) => v);
  if (!shown.length && !stack.length && !str("why_now")) return null;
  const fit = typeof a.fit_score === "number" ? (a.fit_score as number) : null;
  return (
    <Card>
      <CardHeader
        eyebrow="Company profile"
        title={str("why_now") ?? "Target account"}
        hint={a.enriched_at ? `Enriched from public sources ${timeAgo(a.enriched_at as string)}.` : undefined}
        action={fit != null ? <Chip tone={fit >= 70 ? "ok" : "neutral"}>Fit {fit}</Chip> : undefined}
      />
      <div className="space-y-3 px-5 pb-5 text-[13px]">
        {shown.length > 0 && (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {shown.map(([label, v, key]) => {
              const s = src(key);
              return (
                <div key={label} className="min-w-0">
                  <dt className="text-[11.5px] font-[600] text-fg-3">{label}</dt>
                  <dd className="text-fg">
                    {v}
                    {s?.url && (
                      <a href={s.url} target="_blank" rel="noopener noreferrer" className="ml-1.5 text-[11px] text-fg-3 hover:text-fg" title={CONF[s.conf]}>
                        {s.conf} ↗<span className="sr-only"> source (opens in a new tab)</span>
                      </a>
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {stack.length > 0 && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[11.5px] font-[600] text-fg-3">Stack</span>
            {stack.map((t) => (
              <span key={t} className="rounded-full border border-line px-2 py-px text-[11.5px] text-fg-2">
                {t}
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap gap-x-3 text-[12px]">
          {str("website") && (
            <a href={str("website")!} target="_blank" rel="noopener noreferrer" className="text-fg-2 hover:text-fg hover:underline">
              Website ↗
            </a>
          )}
          {str("linkedin_url") && (
            <a href={str("linkedin_url")!} target="_blank" rel="noopener noreferrer" className="text-fg-2 hover:text-fg hover:underline">
              LinkedIn page ↗
            </a>
          )}
        </div>
      </div>
    </Card>
  );
}
