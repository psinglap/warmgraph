import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { devSignInAction, googleSignInAction } from "@/app/actions";
import { devLoginEnabled, googleEnabled } from "@/auth";
import { Brand } from "@/components/shell/Brand";
import { Notice } from "@/components/ui/Notice";
import { getBackendToken } from "@/lib/session";
import { SubmitButton } from "./SubmitButton";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; expired?: string }> }) {
  const sp = await searchParams;
  if (!sp.expired && (await getBackendToken())) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-[380px]">
        <div className="mb-8 flex justify-center">
          <Brand />
        </div>
        <div className="card p-7">
          <h1 className="text-[19px] font-[700] tracking-[-0.01em]">Sign in to Warmgraph</h1>
          <p className="mt-1 text-[13.5px] text-fg-2">Find the conversations that matter, reply well, and publish on time.</p>

          {sp.error && (
            <Notice tone="warn" className="mt-5">
              {sp.error === "email" ? "Enter a valid email address." : "Sign-in didn't complete. Please try again."}
            </Notice>
          )}
          {sp.expired && !sp.error && (
            <Notice tone="info" className="mt-5">
              Your session ended. Sign in again to continue.
            </Notice>
          )}

          <div className="mt-6 space-y-4">
            {googleEnabled && (
              <form action={googleSignInAction}>
                <SubmitButton variant="primary" className="w-full">
                  <GoogleMark /> Continue with Google
                </SubmitButton>
                <p className="mt-2 text-center text-[11.5px] text-fg-3">We ask for Gmail send and read access so you can email accounts from Warmgraph.</p>
              </form>
            )}
            {googleEnabled && devLoginEnabled && (
              <div className="flex items-center gap-3 text-[11px] uppercase tracking-[.12em] text-fg-3">
                <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
              </div>
            )}
            {devLoginEnabled && (
              <form action={devSignInAction} className="space-y-2.5">
                <label htmlFor="email" className="block text-[12.5px] font-[600]">
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="you@company.com"
                  className="h-10 w-full rounded-[10px] border border-line-strong bg-surface px-3 text-[13.5px] placeholder:text-fg-3 focus:border-fg-3 focus:outline-none"
                />
                <SubmitButton variant={googleEnabled ? "secondary" : "primary"} className="w-full">
                  Continue with email (dev)
                </SubmitButton>
              </form>
            )}
            {!googleEnabled && !devLoginEnabled && (
              <Notice tone="warn">Sign-in isn&apos;t configured. Set AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.</Notice>
            )}
          </div>
        </div>
        <p className="mt-6 text-center text-[12px] text-fg-3">
          By continuing you agree to the <a href="/terms" className="underline underline-offset-2 hover:text-fg-2">Terms</a> and{" "}
          <a href="/privacy" className="underline underline-offset-2 hover:text-fg-2">Privacy policy</a>.
        </p>
      </div>
    </main>
  );
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.8-5.5 3.8-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
    </svg>
  );
}
