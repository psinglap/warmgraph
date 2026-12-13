"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Building2, ExternalLink, Search } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Form";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { STAGES, stageLabel } from "@/lib/platforms";
import type { CompanyRow, CompanySource, LatestSignal, PersonBrief } from "@/lib/types-companies";
import { ProfileLinks, SourceChip, signalKind } from "./companyBits";

const NETWORK = [
  { key: "", label: "All" },
  { key: "has", label: "Has a connection" },
  { key: "none", label: "No connection" },
];

const initialsOf = (name: string | null) =>
  (name ?? "?").split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
const month = (d: string) => new Date(d).toLocaleDateString("en", { month: "short", year: "numeric" });
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

export function AccountsList({ accounts, stage, q, network = "", source = "all" }: { accounts: CompanyRow[]; stage: string; q: string; network?: string; source?: CompanySource }) {
  const router = useRouter();
  const [query, setQuery] = useState(q);
  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const a of accounts) m[a.stage] = (m[a.stage] ?? 0) + 1;
    return m;
  }, [accounts]);
  const shown = stage ? accounts.filter((a) => a.stage === stage) : accounts;

  const go = (next: { stage?: string; q?: string; network?: string }) => {
    const p = new URLSearchParams();
    const s = next.stage ?? stage;
    const qq = next.q ?? query;
    const nw = next.network ?? network;
    if (source !== "all") p.set("source", source);
    if (s) p.set("stage", s);
    if (qq) p.set("q", qq);
    if (nw) p.set("network", nw);
    router.push(`/accounts${p.size ? `?${p}` : ""}`, { scroll: false });
  };

  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="stage-filter">
          Stage
        </label>
        <Select id="stage-filter" className="w-full sm:w-44" value={stage} onChange={(e) => go({ stage: e.target.value })}>
          <option value="">Stage: Any ({accounts.length})</option>
          {STAGES.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label} ({counts[s.key] ?? 0})
            </option>
          ))}
        </Select>
        <label className="sr-only" htmlFor="network-filter">
          Network
        </label>
        <Select id="network-filter" className="w-full sm:w-48" value={network} onChange={(e) => go({ network: e.target.value })}>
          {NETWORK.map((n) => (
            <option key={n.key} value={n.key}>
              {n.key ? `Network: ${n.label}` : "Network: All"}
            </option>
          ))}
        </Select>
        <form
          className="relative w-full sm:ml-auto sm:w-64"
          onSubmit={(e) => {
            e.preventDefault();
            go({ q: query });
          }}
          role="search"
        >
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" aria-hidden />
          <Input aria-label="Search companies" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or domain" className="pl-8" />
        </form>
      </div>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<Building2 className="size-4" />} title={accounts.length ? "No companies at this stage" : q ? "No companies match that search" : network ? "No companies match this network filter" : "No companies here yet"}>
            {accounts.length
              ? "Pick another stage, or move a company here from its page."
              : q
                ? "Try a shorter name or the company's domain."
                : network === "has"
                  ? "Upload your LinkedIn connections in Settings → Import, then confirm the matches."
                  : source === "signal"
                    ? "When someone posts about a problem you solve and their profile names a company, it shows up here. Use “Find from signals” to look up recent authors."
                    : source === "map"
                      ? "Build your market map to get target companies."
                      : source === "event"
                        ? "Add guests from an event above and their companies show up here."
                        : "Add a company you want to reach, add guests from events, or build your market map."}
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  {["Company", "Why now", "People to reach", "Stage"].map((h) => (
                    <th key={h} scope="col" className="eyebrow px-4 py-2.5 font-[600]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={a.id} className="border-b border-line align-top last:border-0 hover:bg-surface-2">
                    <td className="w-[240px] px-4 py-3">
                      <Link href={`/accounts/${a.id}`} className="font-[650] text-fg hover:underline">
                        {a.name}
                      </Link>
                      <div className="mt-0.5 text-[12px] text-fg-3">{[a.industry, a.hq || a.country].filter(Boolean).join(" · ") || a.domain || "–"}</div>
                      {(a.employee_range || a.funding_stage) && (
                        <div className="text-[12px] text-fg-3">{[a.employee_range && `${a.employee_range} people`, a.funding_stage].filter(Boolean).join(" · ")}</div>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {a.priority ? <Chip tone={a.priority === 1 ? "lift" : "neutral"}>P{a.priority}</Chip> : null}
                        {a.fit_score != null && (
                          <Chip tone={a.fit_score >= 70 ? "ok" : "neutral"} title="Fit with the profile, 0-100">
                            Fit {a.fit_score}
                          </Chip>
                        )}
                        <SourceChip origin={a.origin} />
                      </div>
                      {(a.network ?? 0) > 0 && (
                        <div className="mt-1 text-[11.5px] text-ok" title={(a.network_by ?? []).map((m) => `${m.name}: ${m.n}`).join(", ")}>
                          {a.network} warm {a.network === 1 ? "path" : "paths"}
                          {(a.network_by ?? []).map((m) => ` · ${initialsOf(m.name)} ${m.n}`).join("")}
                        </div>
                      )}
                    </td>
                    <td className="w-[340px] px-4 py-3">
                      {a.why_now && <p className="mb-1.5 text-[12.5px] text-fg">{a.why_now}</p>}
                      {a.latest_signal ? <SignalCell s={a.latest_signal} n={a.signals_30d} /> : !a.why_now && <span className="text-fg-3">No signals yet</span>}
                      {a.problems?.length > 0 && (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {a.problems.slice(0, 3).map((p) => (
                            <Link key={p.id} href={`/problems/${p.id}`} className="rounded-full border border-line px-2 py-px text-[11px] text-fg-2 hover:border-line-strong hover:text-fg">
                              {p.name}
                            </Link>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {a.people_top.length ? (
                        <ul className="space-y-2">
                          {a.people_top.slice(0, 2).map((p) => (
                            <PersonCell key={p.id} p={p} />
                          ))}
                          {a.people > 2 && (
                            <li>
                              <Link href={`/accounts/${a.id}`} className="text-[12px] font-[600] text-fg-3 hover:text-fg-2">
                                +{a.people - 2} more
                              </Link>
                            </li>
                          )}
                        </ul>
                      ) : (
                        <span className="text-fg-3">–</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <Chip tone={a.stage === "meeting" ? "ok" : a.stage === "replied" ? "lift" : a.stage === "not_now" ? "outline" : "neutral"}>{stageLabel(a.stage)}</Chip>
                      {a.next_step && (
                        <div className="mt-1 max-w-[180px] truncate text-[12px] text-fg-3" title={a.next_step}>
                          {a.next_step}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function SignalCell({ s, n }: { s: LatestSignal; n: number }) {
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center gap-1.5">
        <PlatformDot platform={s.platform} />
        <Chip>{signalKind(s)}</Chip>
        <span className="text-[11.5px] text-fg-3">{month(s.at)}</span>
        {n > 1 && <span className="text-[11.5px] text-fg-3">· {n} in 30 days</span>}
      </div>
      {s.link ? (
        <a href={s.link} {...ext} className="mt-1 line-clamp-1 text-[12.5px] text-fg hover:underline" title={s.title}>
          {s.title} <ExternalLink className="inline size-3 text-fg-3" aria-hidden />
        </a>
      ) : (
        <div className="mt-1 line-clamp-1 text-[12.5px] text-fg">{s.title}</div>
      )}
      {s.tag && <div className="mt-0.5 truncate text-[11.5px] text-fg-3">Matched {s.tag}</div>}
    </div>
  );
}

function PersonCell({ p }: { p: PersonBrief }) {
  return (
    <li className="min-w-0">
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-[600] text-fg">{p.full_name}</span>
        {p.title && <span className="truncate text-[12px] text-fg-3">{p.title}</span>}
        <ProfileLinks p={p} />
      </div>
      {p.what_they_did && (
        <div className="line-clamp-1 text-[12px] text-fg-2" title={p.what_they_did}>
          {p.what_they_did_url ? (
            <a href={p.what_they_did_url} {...ext} className="hover:underline">
              {p.what_they_did}
            </a>
          ) : (
            p.what_they_did
          )}
        </div>
      )}
    </li>
  );
}
