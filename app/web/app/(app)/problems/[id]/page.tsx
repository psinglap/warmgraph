import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProblemDetailView } from "@/components/problems/ProblemDetail";
import { api, ApiError } from "@/lib/api";
import type { ProblemDetail } from "@/lib/types-market";

export const metadata: Metadata = { title: "Problem or use case" };

export default async function ProblemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let item: ProblemDetail;
  try {
    item = await api<ProblemDetail>(`/v1/market/problems/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
  return <ProblemDetailView item={item} />;
}
