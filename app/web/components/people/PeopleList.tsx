"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, PenLine, Search, Star, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip, FilterChip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { cn } from "@/lib/cn";
import { errorText, wg } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import type { MarketPerson, RoleKind } from "@/lib/types-market";
import { PersonDrawer } from "./PersonDrawer";
import { Profiles, REL, ROLE } from "./meta";

type Filter = "first" | "all" | RoleKind;
const ORDER: RoleKind[] = ["champion", "advocate", "buyer", "user"];

export function PeopleList({ people: initial, product, openFirst }: { people: MarketPerson[]; product: string; openFirst?: string }) {
  const toast = useToast();
  const [people, setPeople] = useState(initial);
  const first = people.filter((p) => p.contact_first).length;
  const [filter, setFilter] = useState<Filter>(first && !openFirst ? "first" : "all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(openFirst ?? null);
  const types = ORDER.filter((t) => people.some((p) => p.role_kind === t));
  const count = useMemo(() => {
    const m: Record<string, number> = {};
    for (const p of people) if (p.role_kind) m[p.role_kind] = (m[p.role_kind] ?? 0) + 1;
    return m;
  }, [people]);

  const needle = q.trim().toLowerCase();
  const shown = people.filter(
    (p) =>
      (filter === "all" || (filter === "first" ? p.contact_first : p.role_kind === filter)) &&
      (!needle || `${p.full_name} ${p.company_name ?? ""} ${p.title ?? ""} ${p.github_login ?? ""} ${p.what_they_did ?? ""} ${p.why_them ?? ""}`.toLowerCase().includes(needle)),
  );
  const update = (p: MarketPerson) => setPeople((all) => all.map((x) => (x.id === p.id ? p : x)));

  const star = async (p: MarketPerson) => {
    const v = !p.contact_first;
    update({ ...p, contact_first: v });
    try {
      await wg(`people/${p.id}`, { method: "PATCH", body: { contact_first: v } });
      toast(v ? `${p.full_name} moved to Contact first` : `${p.full_name} removed from Contact first`);
    } catch (e) {
      update(p);
      toast(errorText(e));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip active={filter === "first"} onClick={() => setFilter("first")} count={first}>
          Contact first
        </FilterChip>
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")} count={people.length}>
          All
        </FilterChip>
        {types.map((t) => (
          <FilterChip key={t} active={filter === t} onClick={() => setFilter(t)} count={count[t] ?? 0}>
            {ROLE[t].pill}
          </FilterChip>
        ))}
        <div className="relative w-full sm:ml-auto sm:w-64" role="search">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-3" aria-hidden />
          <Input aria-label="Search people" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, company, login" className="pl-8" />
        </div>
      </div>

      <Card className="overflow-hidden">
        {shown.length === 0 ? (
          <EmptyState icon={<Users className="size-4" />} title={people.length ? (filter === "first" && !needle ? "No one marked Contact first yet" : "No one matches") : "No people yet"}>
            {people.length
              ? filter === "first" && !needle
                ? "Star the people to reach first from All."
                : "Try another filter or a shorter search."
              : `After Live signals, the People agent finds the people behind them: champions, advocates and buyers around ${product}, with their public profiles.`}
          </EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {shown.map((p) => (
              <li key={p.id} className="grid gap-x-5 gap-y-2 px-4 py-3 hover:bg-surface-2 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]">
                <div className="flex min-w-0 items-start gap-1.5">
                  <button
                    type="button"
                    onClick={() => star(p)}
                    aria-pressed={p.contact_first}
                    aria-label={p.contact_first ? `Remove ${p.full_name} from Contact first` : `Contact ${p.full_name} first`}
                    title={p.contact_first ? "Contact first" : "Mark Contact first"}
                    className="mt-[1px] rounded p-0.5 text-fg-3 hover:text-fg"
                  >
                    <Star className={cn("size-3.5", p.contact_first && "fill-current text-warn")} />
                  </button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button type="button" onClick={() => setOpenId(p.id)} className="text-left text-[13.5px] font-[650] text-fg hover:underline">
                        {p.full_name}
                      </button>
                      {p.role_kind ? (
                        <Chip tone={ROLE[p.role_kind].tone} title={ROLE[p.role_kind].hint}>
                          {ROLE[p.role_kind].label}
                        </Chip>
                      ) : (
                        <Chip tone={REL[p.person_type].tone}>{REL[p.person_type].label(product)}</Chip>
                      )}
                      {p.contacted_at && (
                        <Chip tone="ok">
                          <Check className="mr-0.5 inline size-3" aria-hidden />
                          Contacted {timeAgo(p.contacted_at)}
                        </Chip>
                      )}
                    </div>
                    <div className="truncate text-[12.5px] text-fg-2">{[p.title, p.company_name].filter(Boolean).join(" · ") || "–"}</div>
                    {p.target_account_id && (
                      <Link href={`/accounts/${p.target_account_id}`} className="text-[12px] font-[600] text-ok hover:underline">
                        Target: {p.target_account}
                      </Link>
                    )}
                  </div>
                </div>
                <div className="min-w-0 text-[12.5px]">
                  {(p.why_them || p.what_they_did) && <p className="text-fg">{p.why_them || p.what_they_did}</p>}
                  {p.latest_signal ? (
                    <a href={p.latest_signal.url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-fg-3 hover:text-fg hover:underline">
                      Signal: {p.latest_signal.title}
                      {p.signals > 1 && ` (+${p.signals - 1})`}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    p.what_they_did_url && (
                      <a href={p.what_they_did_url} target="_blank" rel="noopener noreferrer" className="mt-0.5 block truncate text-fg-3 hover:text-fg hover:underline">
                        {p.what_they_did_url.replace(/^https?:\/\//, "")}
                        <span className="sr-only"> (opens in a new tab)</span>
                      </a>
                    )
                  )}
                  <div className="mt-1">
                    <Profiles p={p} />
                  </div>
                </div>
                <div className="flex items-start md:justify-end">
                  <Button size="sm" variant={p.draft ? "secondary" : "ghost"} icon={<PenLine className="size-3.5" />} onClick={() => setOpenId(p.id)}>
                    {p.draft ? "Open draft" : "Draft message"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <PersonDrawer person={people.find((p) => p.id === openId) ?? null} product={product} onClose={() => setOpenId(null)} onChange={update} />
    </div>
  );
}
