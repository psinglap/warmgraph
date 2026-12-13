"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/Card";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { runActive, type RunLatest } from "@/lib/types-run";
import { progress } from "./runFormat";
import { Timeline } from "./Timeline";

const POLL_MS = 2000;

export function LiveRunView({ initial }: { initial: RunLatest }) {
  const [data, setData] = useState<RunLatest>(initial);
  const [url, setUrl] = useState(initial.run?.url ?? initial.website_url ?? "");
  const [starting, setStarting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const active = runActive(data.run);

  const refresh = useCallback(async () => {
    try {
      setData(await wg<RunLatest>("run/latest"));
    } catch (e) {
      setError(toNotice(e));
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const t = setInterval(refresh, POLL_MS);
    return () => clearInterval(t);
  }, [active, refresh]);

  const start = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setStarting(true);
    setError(null);
    try {
      const clean = url.trim();
      await wg("run", { body: { url: clean && clean !== data.website_url ? clean : null } });
      await refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setStarting(false);
    }
  };

  const manualRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  const { run, model, agents } = data;
  const p = progress(agents);

  return (
    <div>
      <PageHeader
        eyebrow="Agents"
        title="Live run"
        sub="Enter a URL and the agents run one after another, each using what the ones before it found: profile, competitors, adoption, benchmarks, distribution, live signals, then problems from the signals, the people and companies behind them, and content for the top problem. Drafts only, nothing is posted or sent."
      />

      <section className="card px-5 py-4" aria-label="Start a run">
        <form onSubmit={start} className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <label htmlFor="run-url" className="sr-only">
            Website
          </label>
          <Input
            id="run-url"
            type="text"
            inputMode="url"
            autoComplete="url"
            placeholder="acme.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={active}
            className="sm:flex-1"
          />
          <div className="flex gap-2">
            <Button type="submit" variant="primary" loading={starting} disabled={active || !url.trim()} icon={run ? <RotateCcw className="size-3.5" /> : <Play className="size-3.5" />} className="flex-1 sm:flex-none">
              {active ? "Running…" : run ? "Run again" : "Run live"}
            </Button>
            {run && (
              <Button variant="secondary" onClick={manualRefresh} loading={refreshing} icon={<RefreshCw className="size-3.5" />}>
                Refresh
              </Button>
            )}
          </div>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12.5px] text-fg-2">
          {model.configured ? (
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="size-3.5 text-lift" aria-hidden />
              {model.label}
            </span>
          ) : null}
          {run && (
            <span className="inline-flex items-center gap-2">
              <Chip tone={active ? "lift" : run.status === "failed" ? "crit" : "ok"}>{active ? "Running" : run.status === "failed" ? "Stopped" : "Finished"}</Chip>
              <span className="text-fg-3">
                {active ? `Started ${timeAgo(run.started_at ?? run.created_at)}` : `Finished ${timeAgo(run.finished_at ?? run.created_at)}`}
              </span>
            </span>
          )}
          {run && (
            <span className="num text-fg-3">
              {p.finished} of {p.total} agents finished
              {p.failed > 0 && <> · {p.failed} failed</>}
              {p.skipped > 0 && <> · {p.skipped} skipped</>}
            </span>
          )}
        </div>

        {run && (
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={p.finished} aria-label="Agents finished">
            <div className="h-full rounded-full bg-lift transition-[width] duration-700" style={{ width: `${(p.finished / Math.max(1, p.total)) * 100}%` }} />
          </div>
        )}
      </section>

      {!model.configured && (
        <Notice tone="ai" className="mt-4">
          Add a model key in{" "}
          <Link href="/settings?tab=ai" className="font-[600] text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg">
            Settings → AI
          </Link>{" "}
          (a free Groq key works) to run the agents. Without one, only the live signal scan runs.
        </Notice>
      )}
      <ApiNotice error={error} className="mt-4" />
      {run?.error && (
        <Notice tone="warn" className="mt-4">
          {run.error}
        </Notice>
      )}

      <Timeline agents={agents} />
    </div>
  );
}
