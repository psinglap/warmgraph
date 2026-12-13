"use client";

import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Chip, FilterChip, type Tone } from "@/components/ui/Chip";
import { cn } from "@/lib/cn";
import type { MapData, TargetAccount } from "@/lib/types-map";
import { REL } from "./People";
import { ExtLink, Info, Section } from "./Section";
import { RESULT, label } from "./util";

const SIGNAL: Record<string, string> = {
  eng_blog: "Eng blog", job_post: "Job post", talk: "Talk", github_issue: "GitHub", news: "News", migration: "Migration",
  funding: "Funding", mention: "Mention", launch: "Launch",
};
const CONF: Record<string, { tone: Tone; title: string }> = {
  V: { tone: "ok", title: "Verified: source in the last 18 months" },
  P: { tone: "warn", title: "Probable: older source" },
  U: { tone: "neutral", title: "Unconfirmed" },
};

const select = "h-8 rounded-[8px] border border-line-strong bg-surface px-2 text-[12.5px] text-fg outline-none focus:border-fg-3";

export function TargetsSection({ map, useCase, setUseCase }: { map: MapData; useCase: string | null; setUseCase: (k: string | null) => void }) {
  const product = map.profile?.product_name || map.profile?.company_name || "the product";
  const accounts = map.accounts;
  const ucs = map.use_cases.filter((u) => u.tier === "pitch_now" || u.tier === "design_partner");
  const [q, setQ] = useState("");
  const [industry, setIndustry] = useState("");
  const [country, setCountry] = useState("");
  const [priority, setPriority] = useState("");
  const [network, setNetwork] = useState("");
  const [signal, setSignal] = useState("");
  const opts = (f: (a: TargetAccount) => string | null) => [...new Set(accounts.map(f).filter(Boolean))].sort() as string[];
  const types = [...new Set(accounts.flatMap((a) => a.signals.map((s) => s.type)))];
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return accounts.filter((a) => {
      if (useCase && !a.use_case_keys.includes(useCase)) return false;
      if (industry && a.industry !== industry) return false;
      if (country && a.country !== country) return false;
      if (priority && String(a.priority) !== priority) return false;
      const net = a.network.reduce((s, n) => s + n.count, 0);
      if (network === "yes" && !net) return false;
      if (network === "no" && net) return false;
      if (signal === "none" && a.signals.length) return false;
      if (signal === "people" && !a.people.length) return false;
      if (signal && !["none", "people"].includes(signal) && !a.signals.some((s) => s.type === signal)) return false;
      if (needle) {
        const hay = [a.name, a.domain, a.stack_text, a.leader?.name, ...a.people.map((p) => p.name)].join(" ").toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [accounts, useCase, industry, country, priority, network, signal, q]);

  return (
    <Section id="targets" no="07" eyebrow="Use cases and target companies" title={`Pick a use case, see who runs it, and pitch them in their own words`}>
      {!accounts.length ? (
        <p className="text-[13px] text-fg-3">Target companies appear after the next map run.</p>
      ) : (
        <div>
          {ucs.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-1.5">
              <FilterChip active={!useCase} onClick={() => setUseCase(null)} count={accounts.length}>
                All
              </FilterChip>
              {ucs.map((u) => (
                <FilterChip key={u.key} active={useCase === u.key} onClick={() => setUseCase(useCase === u.key ? null : u.key)} dot={RESULT[u.result].color} count={accounts.filter((a) => a.use_case_keys.includes(u.key)).length}>
                  {u.name}
                </FilterChip>
              ))}
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-fg-3" aria-hidden />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company, person, stack" aria-label="Search companies" className={cn(select, "w-56 pl-7")} />
            </label>
            <select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className={select}>
              <option value="">Industry</option>
              {opts((a) => a.industry).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <select aria-label="Country" value={country} onChange={(e) => setCountry(e.target.value)} className={select}>
              <option value="">Country</option>
              {opts((a) => a.country).map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
            <select aria-label="Priority" value={priority} onChange={(e) => setPriority(e.target.value)} className={select}>
              <option value="">Priority</option>
              {["1", "2", "3"].map((o) => (
                <option key={o} value={o}>
                  P{o}
                </option>
              ))}
            </select>
            <select aria-label="Network" value={network} onChange={(e) => setNetwork(e.target.value)} className={select}>
              <option value="">Network</option>
              <option value="yes">Has connections</option>
              <option value="no">No connections yet</option>
            </select>
            <select aria-label="Signal" value={signal} onChange={(e) => setSignal(e.target.value)} className={select}>
              <option value="">Signal</option>
              <optgroup label="Public signal">
                {types.map((t) => (
                  <option key={t} value={t}>
                    {SIGNAL[t] ?? label(t)}
                  </option>
                ))}
                <option value="none">No signal yet</option>
              </optgroup>
              <optgroup label="People">
                <option value="people">People around {product}</option>
              </optgroup>
            </select>
          </div>
          <p className="num mb-2 text-[12px] text-fg-3">
            {shown.length} of {accounts.length} companies
          </p>
          <div className="overflow-x-auto rounded-[12px] border border-line scroll-thin">
            <table className="w-full min-w-[1180px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line">
                  {["Company", "People & GitHub", "Use cases", "Pri", "Stack / evidence", "Tech leader", "Workload today", "Public signal", "Network"].map((h) => (
                    <th key={h} className="eyebrow px-3 py-2 font-[600]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((a) => (
                  <AccountRow key={a.id} a={a} map={map} product={product} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Section>
  );
}

function AccountRow({ a, map, product }: { a: TargetAccount; map: MapData; product: string }) {
  const [open, setOpen] = useState(false);
  const net = a.network.reduce((s, n) => s + n.count, 0);
  const byType = new Map<string, number>();
  a.people.forEach((p) => byType.set(p.type, (byType.get(p.type) ?? 0) + 1));
  const kit = a.slide_url || a.kit_url || a.repo_url;
  const ucName = (k: string) => map.use_cases.find((u) => u.key === k)?.name ?? k;
  return (
    <>
      <tr id={`acc-${a.id}`} className="scroll-mt-6 border-b border-line align-top last:border-0">
        <td className="w-[180px] px-3 py-2.5">
          <a href={`/accounts/${a.id}`} className="font-[650] text-fg hover:underline">
            {a.name}
          </a>
          <div className="text-[11.5px] text-fg-3">{[a.country, a.industry].filter(Boolean).join(" · ")}</div>
          {kit && (
            <div className="mt-1.5 rounded-[8px] border border-line px-2 py-1.5 text-[11.5px]">
              <div className="flex flex-wrap gap-x-2">
                {a.slide_url && <ExtLink href={a.slide_url}>Slide ↗</ExtLink>}
                {a.kit_url && <ExtLink href={a.kit_url}>Kit ↗</ExtLink>}
                {a.repo_url && <ExtLink href={a.repo_url}>GitHub ↗</ExtLink>}
              </div>
            </div>
          )}
        </td>
        <td className="w-[150px] px-3 py-2.5">
          {a.people.length ? (
            <>
              <Chip tone="ok">
                {a.people.length} around {product}
              </Chip>
              <div className="mt-1 text-[11.5px] text-fg-2">{[...byType.entries()].map(([t, n]) => `${n} ${t in REL ? REL[t as keyof typeof REL].label(product).toLowerCase() : t}`).join(" · ")}</div>
              <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="mt-0.5 text-[11.5px] font-[600] text-fg hover:underline">
                Details {open ? "▾" : "▸"}
              </button>
            </>
          ) : (
            <span className="text-fg-3">–</span>
          )}
        </td>
        <td className="w-[140px] px-3 py-2.5 text-fg-2">{a.use_case_keys.map(ucName).join(", ") || "–"}</td>
        <td className="num px-3 py-2.5 font-[650]">{a.priority ? `P${a.priority}` : "–"}</td>
        <td className="max-w-[200px] px-3 py-2.5 text-fg-2">
          {a.stack_text ?? "–"}
          <Info url={a.stack_url} />
        </td>
        <td className="w-[150px] px-3 py-2.5">
          {a.leader ? (
            <>
              <div className="text-fg">{a.leader.name}</div>
              <div className="text-[11.5px] text-fg-2">{a.leader.title}</div>
              {a.leader.conf && (
                <Chip tone={CONF[a.leader.conf].tone} title={CONF[a.leader.conf].title} className="mt-0.5">
                  {a.leader.conf}
                </Chip>
              )}
            </>
          ) : (
            <span className="text-fg-3">not found</span>
          )}
        </td>
        <td className="max-w-[220px] px-3 py-2.5 text-fg-2">
          {a.workload && <p>{a.workload}</p>}
          {a.pitch && <p className={cn(a.workload && "mt-1", "text-fg")}>{a.pitch}</p>}
        </td>
        <td className="max-w-[260px] px-3 py-2.5">
          {a.signals.length ? (
            <ul className="space-y-1">
              {a.signals.slice(0, 4).map((s) => (
                <li key={s.url} className="text-fg-2">
                  <Chip tone="lift" className="mr-1 uppercase tracking-wide">
                    {SIGNAL[s.type] ?? label(s.type)}
                  </Chip>
                  <ExtLink href={s.url}>
                    {s.text}
                    {s.month ? ` ${s.month}` : ""} ↗
                  </ExtLink>
                </li>
              ))}
            </ul>
          ) : (
            <span className="text-fg-3">None found yet</span>
          )}
        </td>
        <td className="w-[120px] px-3 py-2.5">
          {net ? (
            <>
              <div className="num font-[650]">{net}</div>
              <ul className="text-[11.5px] text-fg-2">
                {a.network.map((n) => (
                  <li key={n.member}>
                    {n.member} · <span className="num">{n.count}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <span className="text-fg-3">–</span>
          )}
        </td>
      </tr>
      {open && (
        <tr className="border-b border-line bg-surface-2/40">
          <td colSpan={9} className="px-3 py-2.5">
            <div className="eyebrow mb-1.5">People to engage</div>
            <ul className="space-y-1 text-[12.5px]">
              {a.people.map((p) => (
                <li key={p.id} className="flex flex-wrap gap-x-2">
                  <span className="font-[600]">{p.name}</span>
                  <span className="text-fg-3">{p.type in REL ? REL[p.type as keyof typeof REL].label(product) : p.type}</span>
                  {p.did && (
                    <span className="text-fg-2">
                      {p.did} {p.url && <ExtLink href={p.url}>↗</ExtLink>}
                    </span>
                  )}
                  {p.first_step && <span className="text-fg-2">· {p.first_step}</span>}
                </li>
              ))}
            </ul>
          </td>
        </tr>
      )}
    </>
  );
}
