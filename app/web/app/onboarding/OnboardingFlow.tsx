"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Mail, MessageSquare } from "lucide-react";
import { googleSignInAction } from "@/app/actions";
import { Button } from "@/components/ui/Button";
import { ChipInput } from "@/components/ui/ChipInput";
import { Field, Input, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { Skeleton } from "@/components/ui/Skeleton";
import { Toggle } from "@/components/ui/Toggle";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import type { Connection } from "@/lib/types";

type Preview = { name: string; website_url: string; title: string; description: string };

const STEPS = ["Your company", "Confirm profile", "Connect apps"];

export function OnboardingFlow({ initialStep, googleEnabled, canCancel }: { initialStep: number; googleEnabled: boolean; canCancel: boolean }) {
  const [step, setStep] = useState(initialStep);
  return (
    <div>
      <ol className="mb-6 flex items-center justify-center gap-2" aria-label="Setup progress">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const done = n < step;
          const active = n === step;
          return (
            <li key={label} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-[11.5px] font-[700]",
                  done ? "bg-main text-on-main" : active ? "bg-accent text-on-accent" : "bg-surface-3 text-fg-3",
                )}
                aria-current={active ? "step" : undefined}
              >
                {done ? <Check className="size-3.5" /> : n}
              </span>
              <span className={cn("hidden text-[12.5px] font-[600] sm:inline", active ? "text-fg" : "text-fg-3")}>{label}</span>
              {n < STEPS.length && <span className="mx-1 h-px w-6 bg-line-strong" aria-hidden />}
            </li>
          );
        })}
      </ol>
      <div className="card p-7">
        {step === 1 && <StepWebsite onDone={() => setStep(2)} />}
        {step === 2 && <StepProfile onDone={() => setStep(3)} />}
        {step === 3 && <StepConnect googleEnabled={googleEnabled} />}
      </div>
      {canCancel && step === 1 && (
        <p className="mt-4 text-center text-[12.5px] text-fg-3">
          <Link href="/" className="underline underline-offset-2 hover:text-fg-2">
            Back to your workspace
          </Link>
        </p>
      )}
    </div>
  );
}

function StepWebsite({ onDone }: { onDone: () => void }) {
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ws = await wg<{ id: string }>("workspaces", { body: { website_url: url } });
      await fetch("/api/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: ws.id }) });
      onDone();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit}>
      <h1 className="text-[19px] font-[700] tracking-[-0.01em]">What&apos;s your company website?</h1>
      <p className="mt-1 text-[13.5px] text-fg-2">We read your homepage to get started. You can change everything later.</p>
      <div className="mt-6">
        <label htmlFor="website" className="sr-only">
          Company website
        </label>
        <Input id="website" autoFocus required placeholder="acme.com" value={url} onChange={(e) => setUrl(e.target.value)} className="h-11 text-[15px]" />
      </div>
      <ApiNotice error={error} className="mt-4" />
      <Button type="submit" variant="primary" loading={busy} className="mt-5 h-10 w-full" icon={!busy && <ArrowRight className="size-4" />}>
        Continue
      </Button>
    </form>
  );
}

function StepProfile({ onDone }: { onDone: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [oneLiner, setOneLiner] = useState("");
  const [category, setCategory] = useState("");
  const [competitors, setCompetitors] = useState<string[]>([]);
  const [keywords, setKeywords] = useState<string[]>([]);
  const [buildMap, setBuildMap] = useState(true);
  const [error, setError] = useState<NoticeError | null>(null);

  useEffect(() => {
    wg<Preview>("onboarding/preview")
      .then((p) => {
        setPreview(p);
        setOneLiner(p.description || p.title || "");
      })
      .catch((e) => {
        setError(toNotice(e));
        setPreview({ name: "", website_url: "", title: "", description: "" });
      });
  }, []);

  const next = (e: React.FormEvent) => {
    e.preventDefault();
    sessionStorage.setItem("wg_onboarding", JSON.stringify({ one_liner: oneLiner || null, category: category || null, competitors, keywords, build_map: buildMap }));
    onDone();
  };

  if (!preview) {
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Reading your homepage">
        <Skeleton className="h-6 w-2/3" />
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-9 w-full" />
        <p className="text-[12.5px] text-fg-3">Reading your homepage…</p>
      </div>
    );
  }

  return (
    <form onSubmit={next} className="space-y-5">
      <div>
        <h1 className="text-[19px] font-[700] tracking-[-0.01em]">Does this sound like {preview.name || "you"}?</h1>
        <p className="mt-1 text-[13.5px] text-fg-2">We filled this in from {preview.website_url?.replace(/^https?:\/\//, "") || "your homepage"}. Edit anything that&apos;s off.</p>
      </div>
      <ApiNotice error={error} />
      <Field label="What you do, in one line">{(id) => <Textarea id={id} rows={3} value={oneLiner} onChange={(e) => setOneLiner(e.target.value)} placeholder="We help … do … without …" />}</Field>
      <Field label="Category" hint="How a buyer would describe what you sell.">
        {(id) => <Input id={id} value={category} onChange={(e) => setCategory(e.target.value)} placeholder="e.g. Expense management for small teams" />}
      </Field>
      <Field label="Competitors" hint="Press Enter after each one.">
        {(id) => <ChipInput id={id} value={competitors} onChange={setCompetitors} placeholder="Add a competitor or the tool people use today" />}
      </Field>
      <Field label="Starter keywords (optional)" hint="Phrases people use when they have the problem you solve.">
        {(id) => <ChipInput id={id} value={keywords} onChange={setKeywords} placeholder="A phrase people write when they have the problem" />}
      </Field>
      <div className="flex items-start justify-between gap-4 rounded-[12px] border border-line bg-surface-2 px-4 py-3">
        <div>
          <div className="text-[13.5px] font-[600]">Build my market map now</div>
          <p className="text-[12.5px] text-fg-2">Pains, use cases, competitors and channels. Takes a few minutes in the background.</p>
        </div>
        <Toggle checked={buildMap} onChange={setBuildMap} label="Build my market map now" />
      </div>
      <Button type="submit" variant="primary" className="h-10 w-full" icon={<ArrowRight className="size-4" />}>
        Continue
      </Button>
    </form>
  );
}

function StepConnect({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const [gmail, setGmail] = useState<boolean | null>(null);
  const [slackToken, setSlackToken] = useState("");
  const [slackChannel, setSlackChannel] = useState("");
  const [slackDone, setSlackDone] = useState(false);
  const [busy, setBusy] = useState<"slack" | "finish" | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);

  useEffect(() => {
    wg<{ connections: Connection[] }>("connections")
      .then((r) => {
        setGmail(r.connections.some((c) => c.provider === "gmail" && c.status === "active"));
        setSlackDone(r.connections.some((c) => c.provider === "slack" && c.status === "active"));
      })
      .catch(() => setGmail(false));
  }, []);

  const connectSlack = async () => {
    setBusy("slack");
    setError(null);
    try {
      await wg("connections", { body: { provider: "slack", secret: slackToken, label: "Slack", slack_channel_id: slackChannel || null } });
      setSlackDone(true);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const finish = async () => {
    setBusy("finish");
    setError(null);
    let saved: Record<string, unknown> = { competitors: [], keywords: [], build_map: true };
    try {
      saved = { ...saved, ...JSON.parse(sessionStorage.getItem("wg_onboarding") ?? "{}") };
    } catch {
      /* use defaults */
    }
    try {
      await wg("onboarding/complete", { body: saved });
      sessionStorage.removeItem("wg_onboarding");
      router.push("/");
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[19px] font-[700] tracking-[-0.01em]">Connect your apps</h1>
        <p className="mt-1 text-[13.5px] text-fg-2">Optional. Gmail lets you email accounts from Warmgraph; Slack gets your morning digest.</p>
      </div>

      <div className="rounded-[12px] border border-line p-4">
        <div className="flex items-center gap-3">
          <Mail className="size-4 text-fg-3" aria-hidden />
          <div className="flex-1">
            <div className="text-[13.5px] font-[600]">Gmail</div>
            <p className="text-[12.5px] text-fg-2">{gmail ? "Connected through your Google sign-in." : "Send and track emails from your own address."}</p>
          </div>
          {gmail ? (
            <span className="inline-flex items-center gap-1 text-[12.5px] font-[600] text-ok">
              <Check className="size-3.5" /> Connected
            </span>
          ) : googleEnabled ? (
            <form action={googleSignInAction}>
              <input type="hidden" name="redirectTo" value="/onboarding?step=3" />
              <Button type="submit" size="sm">
                Connect
              </Button>
            </form>
          ) : (
            <span className="text-[12px] text-fg-3">Needs Google sign-in</span>
          )}
        </div>
      </div>

      <div className="rounded-[12px] border border-line p-4">
        <div className="flex items-center gap-3">
          <MessageSquare className="size-4 text-fg-3" aria-hidden />
          <div className="flex-1">
            <div className="text-[13.5px] font-[600]">Slack</div>
            <p className="text-[12.5px] text-fg-2">Post digests to a channel.</p>
          </div>
          {slackDone && (
            <span className="inline-flex items-center gap-1 text-[12.5px] font-[600] text-ok">
              <Check className="size-3.5" /> Connected
            </span>
          )}
        </div>
        {!slackDone && (
          <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_140px_auto]">
            <Input aria-label="Slack bot token" placeholder="xoxb-…" value={slackToken} onChange={(e) => setSlackToken(e.target.value)} />
            <Input aria-label="Slack channel ID" placeholder="Channel ID" value={slackChannel} onChange={(e) => setSlackChannel(e.target.value)} />
            <Button onClick={connectSlack} loading={busy === "slack"} disabled={!slackToken.trim()}>
              Connect
            </Button>
          </div>
        )}
      </div>

      <ApiNotice error={error} />
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={finish} className="text-[13px] font-[600] text-fg-3 hover:text-fg-2" disabled={busy !== null}>
          Skip for now
        </button>
        <Button variant="primary" onClick={finish} loading={busy === "finish"} icon={busy !== "finish" && <ArrowRight className="size-4" />}>
          Go to Today
        </Button>
      </div>
    </div>
  );
}
