import type { Metadata } from "next";
import { CompetitorMap } from "@/components/competitors/CompetitorMap";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { MapData } from "@/lib/types-map";

export const metadata: Metadata = { title: "Competitor map" };

export default async function CompetitorsPage() {
  const { data, error } = await apiSafe<MapData>("/v1/map");
  return (
    <>
      <PageHeader eyebrow="Market map" title="Competitor map" sub="Who else solves this, where each one is concentrated, and where you win or lose against them." />
      {error || !data ? <Notice tone="warn">{error ?? "Couldn't load competitors."}</Notice> : <CompetitorMap map={data} />}
    </>
  );
}
