import type { Metadata } from "next";
import { LiveRunView } from "@/components/run/LiveRunView";
import { api } from "@/lib/api";
import type { RunLatest } from "@/lib/types-run";

export const metadata: Metadata = { title: "Live run" };

export default async function RunPage() {
  const latest = await api<RunLatest>("/v1/run/latest");
  return <LiveRunView initial={latest} />;
}
