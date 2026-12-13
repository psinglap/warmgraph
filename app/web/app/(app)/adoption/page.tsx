import type { Metadata } from "next";
import { AdoptionSection } from "@/components/map/Adoption";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { MapData } from "@/lib/types-map";

export const metadata: Metadata = { title: "Adoption" };

export default async function AdoptionPage() {
  const { data, error } = await apiSafe<MapData>("/v1/map");
  return (
    <>
      <PageHeader eyebrow="Market map" title="Adoption" sub="How the category is used today: GitHub size against momentum, monthly client downloads, growth, and where engineers gather." />
      {error || !data ? <Notice tone="warn">{error ?? "Couldn't load adoption."}</Notice> : <AdoptionSection map={data} />}
    </>
  );
}
