"use client";

import { useState } from "react";
import { PageHeader } from "@/components/ui/Card";
import type { MapData } from "@/lib/types-map";
import { AdoptionSection } from "./Adoption";
import { BenchmarksSection } from "./Benchmarks";
import { DistributionSection } from "./Distribution";
import { MethodSection } from "./Method";
import { PeopleSection } from "./People";
import { ProblemsSection } from "./Problems";
import { ProfileSection } from "./Profile";
import { RunBar } from "./RunBar";
import { TargetsSection } from "./Targets";
import { SolutionsSection, UseCaseMapSection } from "./UseCases";
import { scrollToId } from "./util";

const NAV: [string, string][] = [
  ["profile", "Profile"],
  ["adoption", "01 Adoption"],
  ["problems", "02 Problems"],
  ["benchmarks", "03 Benchmarks"],
  ["usecase-map", "04 Use cases"],
  ["solutions", "05 Solutions"],
  ["people", "06 People"],
  ["targets", "07 Companies"],
  ["distribution", "Distribution"],
  ["method", "How it was built"],
];

/** The market map, in the GTM skills' order and numbering. */
export function MapView({ map }: { map: MapData }) {
  const [useCase, setUseCase] = useState<string | null>(null);
  const product = map.profile?.product_name || map.profile?.company_name;
  return (
    <div>
      <PageHeader eyebrow="Market Map" title={product ? `${product}'s market, in one place` : "Your market, in one place"} />
      <RunBar run={map.run} />
      <nav aria-label="Map sections" className="mb-5 flex gap-1.5 overflow-x-auto pb-1 scroll-thin sm:flex-wrap">
        {NAV.map(([id, l]) => (
          <a key={id} href={`#${id}`} className="shrink-0 rounded-full border border-line bg-surface px-2.5 py-1 text-[12px] font-[550] text-fg-2 hover:border-line-strong hover:text-fg">
            {l}
          </a>
        ))}
      </nav>
      <div className="space-y-5">
        <ProfileSection map={map} />
        <AdoptionSection map={map} />
        <ProblemsSection map={map} />
        <BenchmarksSection map={map} />
        <UseCaseMapSection map={map} />
        <SolutionsSection
          map={map}
          onSeeAccounts={(k) => {
            setUseCase(k);
            scrollToId("targets");
          }}
        />
        <PeopleSection map={map} />
        <TargetsSection map={map} useCase={useCase} setUseCase={setUseCase} />
        <DistributionSection channels={map.channels} />
        <MethodSection map={map} />
      </div>
    </div>
  );
}
