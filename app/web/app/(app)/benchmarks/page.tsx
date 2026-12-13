import type { Metadata } from "next";
import { BenchmarksView } from "@/components/benchmarks/BenchmarksView";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { MapData } from "@/lib/types-map";

export const metadata: Metadata = { title: "Benchmarks" };

export default async function BenchmarksPage() {
  const { data, error } = await apiSafe<MapData>("/v1/map");
  const product = data?.profile?.product_name || data?.profile?.company_name || "the product";
  return (
    <>
      <PageHeader eyebrow="Market map" title="Benchmarks" sub={`The category's common benchmarks, published numbers for ${product} and its competitors, and the benchmarks worth running.`} />
      {error || !data ? <Notice tone="warn">{error ?? "Couldn't load benchmarks."}</Notice> : <BenchmarksView map={data} />}
    </>
  );
}
