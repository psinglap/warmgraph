import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccountDetailView } from "@/components/accounts/AccountDetail";
import { api, ApiError } from "@/lib/api";
import type { AccountDetail } from "@/lib/types";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  let account: AccountDetail;
  try {
    account = await api<AccountDetail>(`/v1/accounts/${id}`);
  } catch (e) {
    if (e instanceof ApiError && (e.status === 404 || e.status === 422)) notFound();
    throw e;
  }
  return <AccountDetailView account={account} />;
}
