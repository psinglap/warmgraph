import type { Metadata } from "next";
import { PeopleList } from "@/components/people/PeopleList";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { PeoplePayload } from "@/lib/types-market";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ person?: string }> }) {
  const { person } = await searchParams;
  const { data, error } = await apiSafe<PeoplePayload>("/v1/market/people");
  const product = data?.product || "the product";
  return (
    <>
      <PageHeader
        eyebrow="From live signals"
        title="People"
        sub={`The people behind the signals: champions, advocates and buyers around ${product}, with their public profiles and a first step.`}
      />
      {error || !data ? <Notice tone="warn">{error ?? "Couldn't load people."}</Notice> : <PeopleList people={data.people} product={product} openFirst={person} />}
    </>
  );
}
