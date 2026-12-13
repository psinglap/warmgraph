import type { Metadata } from "next";
import { DistributionView } from "@/components/distribution/DistributionView";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { DistributionPayload } from "@/lib/types-market";

export const metadata: Metadata = { title: "Distribution" };

export default async function DistributionPage() {
  const { data, error } = await apiSafe<DistributionPayload>("/v1/market/distribution");
  const product = data?.product || "the product";
  return (
    <>
      <PageHeader
        title="Distribution"
        sub={`Where ${product} should be listed and posted: platforms where similar products are already listed, then the communities, newsletters and events its users follow.`}
      />
      {error || !data ? <Notice tone="warn">{error ?? "Couldn't load distribution."}</Notice> : <DistributionView data={data} />}
    </>
  );
}
