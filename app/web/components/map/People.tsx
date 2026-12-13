"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip, FilterChip, type Tone } from "@/components/ui/Chip";
import type { MapData, MapPerson } from "@/lib/types-map";
import { ExtLink, Section } from "./Section";
import { scrollToId } from "./util";

export const REL: Record<MapPerson["person_type"], { label: (p: string) => string; tone: Tone; dot: string }> = {
  builder: { label: (p) => `Builds on ${p}`, tone: "ok", dot: "var(--ok)" },
  contributor: { label: () => "Contributor", tone: "lift", dot: "var(--brand-lift)" },
  engineer: { label: () => "Engineer at a target", tone: "warn", dot: "var(--warn)" },
  alumni: { label: () => "Alum, can refer", tone: "neutral", dot: "var(--d-team)" },
  voice: { label: () => "Voice", tone: "outline", dot: "var(--d-social)" },
};

type Filter = "first" | "all" | MapPerson["person_type"];

export function PeopleSection({ map }: { map: MapData }) {
  const product = map.profile?.product_name || map.profile?.company_name || "the product";
  const people = map.people;
  const first = people.filter((p) => p.contact_first);
  const [filter, setFilter] = useState<Filter>(first.length ? "first" : "all");
  const [all, setAll] = useState(false);
  const shown = people.filter((p) => filter === "all" || (filter === "first" ? p.contact_first : p.person_type === filter));
  const rows = all ? shown : shown.slice(0, 8);
  const types = (Object.keys(REL) as MapPerson["person_type"][]).filter((t) => people.some((p) => p.person_type === t));
  return (
    <Section
      id="people"
      no="06"
      eyebrow="People and community"
      title={`${people.length} ${people.length === 1 ? "person" : "people"} already around ${product}, in one list`}
      sub={map.headlines.people?.subtitle}
    >
      {!people.length ? (
        <p className="text-[13px] text-fg-3">People appear after the next map run.</p>
      ) : (
        <div>
          <div className="mb-3 flex flex-wrap gap-1.5">
            {first.length > 0 && (
              <FilterChip active={filter === "first"} onClick={() => setFilter("first")} count={first.length}>
                Contact first
              </FilterChip>
            )}
            <FilterChip active={filter === "all"} onClick={() => setFilter("all")} count={people.length}>
              All
            </FilterChip>
            {types.map((t) => (
              <FilterChip key={t} active={filter === t} onClick={() => setFilter(t)} dot={REL[t].dot} count={people.filter((p) => p.person_type === t).length}>
                {REL[t].label(product)}
              </FilterChip>
            ))}
          </div>
          <div className="overflow-x-auto rounded-[12px] border border-line scroll-thin">
            <table className="w-full min-w-[860px] text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line">
                  {["Person", "Company and role", "Relationship", "What they built or talk about", "First step", "Profiles"].map((h) => (
                    <th key={h} className="eyebrow px-3 py-2 font-[600]">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id} className="border-b border-line align-top last:border-0">
                    <td className="px-3 py-2.5">
                      <div className="font-[650] text-fg">{p.full_name}</div>
                      {p.contact_first && (
                        <Chip tone="new" className="mt-1 uppercase tracking-wide">
                          Contact first
                        </Chip>
                      )}
                      <div className="mt-0.5 text-[11.5px] text-fg-3">{[p.github_login ? `@${p.github_login}` : null, p.location].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="text-fg">{p.company_name ?? "–"}</div>
                      {p.title && <div className="text-fg-2">{p.title}</div>}
                      {p.target_account && (
                        <button type="button" onClick={() => scrollToId(`acc-${p.target_account_id}`)} className="mt-0.5 text-left text-[11.5px] font-[600] text-ok hover:underline">
                          Target account: {p.target_account}
                        </button>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <Chip tone={REL[p.person_type].tone}>{REL[p.person_type].label(product)}</Chip>
                    </td>
                    <td className="max-w-[260px] px-3 py-2.5 text-fg-2">
                      {p.what_they_did}
                      {p.what_they_did_url && (
                        <>
                          {" "}
                          <ExtLink href={p.what_they_did_url} icon>
                            link
                          </ExtLink>
                        </>
                      )}
                    </td>
                    <td className="max-w-[220px] px-3 py-2.5 text-fg-2">{p.first_step}</td>
                    <td className="px-3 py-2.5">
                      <Profiles p={p} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {shown.length > 8 && (
            <Button size="sm" variant="ghost" className="mt-2" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${shown.length} people`}
            </Button>
          )}
        </div>
      )}
    </Section>
  );
}

function Profiles({ p }: { p: MapPerson }) {
  const links: [string, string | null, boolean?][] = [
    ["GitHub", p.github_login ? `https://github.com/${p.github_login}` : null],
    ["LinkedIn", p.linkedin_url, p.linkedin_mark === "self"],
    ["X", p.x_handle ? `https://x.com/${p.x_handle}` : null],
    ["Bluesky", p.bluesky],
    ["Site", p.site],
  ];
  return (
    <div className="flex flex-wrap gap-x-2 gap-y-0.5">
      {links
        .filter(([, u]) => !!u)
        .map(([l, u, tick]) => (
          <ExtLink key={l} href={u}>
            {l}
            {tick && <Check className="ml-0.5 inline size-3 text-ok" aria-label="listed by the person" />}
          </ExtLink>
        ))}
      {!p.linkedin_url && p.linkedin_search && <ExtLink href={p.linkedin_search}>Search LinkedIn</ExtLink>}
    </div>
  );
}
