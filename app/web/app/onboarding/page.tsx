import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { googleEnabled } from "@/auth";
import { Brand } from "@/components/shell/Brand";
import { getCurrentWorkspace, getMe } from "@/lib/api";
import { getBackendToken } from "@/lib/session";
import { OnboardingFlow } from "./OnboardingFlow";

export const metadata: Metadata = { title: "Set up" };

export default async function OnboardingPage({ searchParams }: { searchParams: Promise<{ new?: string; step?: string }> }) {
  if (!(await getBackendToken())) redirect("/login");
  const me = await getMe();
  if (!me) redirect("/login?expired=1");
  const sp = await searchParams;
  const current = await getCurrentWorkspace();
  const fresh = sp.new === "1" || !current;
  if (!fresh && current?.onboarded_at) redirect("/");
  const initialStep = fresh ? 1 : sp.step === "3" ? 3 : 2;
  return (
    <main className="min-h-screen px-4 py-10">
      <div className="mx-auto w-full max-w-[560px]">
        <div className="mb-10 flex justify-center">
          <Brand />
        </div>
        <OnboardingFlow initialStep={initialStep} googleEnabled={googleEnabled} canCancel={fresh && Boolean(current?.onboarded_at)} />
      </div>
    </main>
  );
}
