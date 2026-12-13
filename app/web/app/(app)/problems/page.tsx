import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { ProblemsList } from "@/components/problems/ProblemsList";
import { Rising } from "@/components/problems/Rising";
import { apiSafe } from "@/lib/api";
import type { ProblemsPayload } from "@/lib/types-market";

export const metadata: Metadata = { title: "Problems" };

export default async function ProblemsPage() {
  const { data, error } = await apiSafe<ProblemsPayload>("/v1/market/problems");
  const product = data?.product || "the product";
  return (
    <>
      <PageHeader
        eyebrow="Market map"
        title="Problems"
        sub={`Patterns in live signals: the same issue raised again and again, the numbers behind it, how ${product} answers it, and the blog and GitHub use case to write for it.`}
      />
      {error || !data ? (
        <Notice tone="warn">{error ?? "Couldn't load problems."}</Notice>
      ) : (
        <div className="space-y-5">
          <Rising candidates={data.candidates} checkedAt={data.checked_at} />
          <ProblemsList items={data.items} />
        </div>
      )}
    </>
  );
}
