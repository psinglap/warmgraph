"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { AlertTriangle, Check, ExternalLink, Upload, Users, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import { SENIORITY_LABEL, type NetworkImportResult, type NetworkMatch, type NetworkSummary } from "@/lib/types-brand";
import { Panel } from "./shared";

export function NetworkImport({ summary, matches }: { summary: NetworkSummary; matches: NetworkMatch[] }) {
  return (
    <div className="space-y-5">
      <UploadPanel summary={summary} />
      <ReviewPanel matches={matches} />
      <NetworkPanel summary={summary} />
    </div>
  );
}

function UploadPanel({ summary }: { summary: NetworkSummary }) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const [result, setResult] = useState<NetworkImportResult | null>(null);

  const upload = async (file: File) => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      if (file.size > 15_000_000) throw new Error("That file is too large. Upload the Connections.csv from your LinkedIn export.");
      const csv = await file.text();
      const r = await wg<NetworkImportResult>("network/import", { body: { csv } });
      setResult(r);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const removeMine = async () => {
    if (!window.confirm("Remove every connection you uploaded? People stay in Accounts, without your warm path.")) return;
    try {
      const r = await wg<{ removed: number }>("network/mine", { method: "DELETE" });
      toast(`${r.removed} connections removed`);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    }
  };

  return (
    <Panel
      title="Your LinkedIn connections"
      hint="Each team member uploads their own export. Connections stay theirs; only counts and the most relevant people per account are shown. The file itself isn't kept."
    >
      <ol className="list-decimal space-y-1 pl-5 text-[13px] text-fg-2">
        <li>
          On LinkedIn, open{" "}
          <a href="https://www.linkedin.com/mypreferences/d/download-my-data" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-fg underline">
            Get a copy of your data <ExternalLink className="size-3" aria-hidden />
          </a>{" "}
          and pick <span className="font-[600] text-fg">Connections</span>.
        </li>
        <li>When the email arrives, download it and upload <span className="font-mono text-[12px] text-fg">Connections.csv</span> here.</li>
        <li>Confirm the matches below. Nothing shows on accounts until it is confirmed.</li>
      </ol>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept=".csv,text/csv" className="sr-only" id="connections-csv" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        <Button variant="primary" loading={busy} icon={<Upload className="size-4" />} onClick={() => input.current?.click()}>
          Upload Connections.csv
        </Button>
        {summary.members.some((m) => m.connections > 0) && (
          <Button variant="ghost" onClick={removeMine}>
            Remove my connections
          </Button>
        )}
      </div>
      <ApiNotice error={error} className="mt-4" />
      {result && (
        <Notice tone="info" className="mt-4">
          <div className="font-[600] text-fg">
            {result.kept} connections loaded · {result.matched} at your accounts · {result.to_review} new to review
          </div>
          <div className="mt-1 text-[12.5px]">
            {result.people_new} new people, {result.people_updated} already known. Skipped {result.dropped_no_company} with no company
            {result.dropped_no_link ? `, ${result.dropped_no_link} with no profile link` : ""}
            {result.duplicates ? `, ${result.duplicates} duplicates` : ""}.
          </div>
        </Notice>
      )}
      {summary.members.length > 0 && (
        <ul className="mt-5 flex flex-wrap gap-2">
          {summary.members.map((m) => (
            <li key={m.user_id} className="inline-flex items-center gap-2 rounded-full border border-line px-2.5 py-1 text-[12.5px]">
              <span className="flex size-5 items-center justify-center rounded-full bg-surface-3 text-[10px] font-[700] text-fg-2">{m.initials}</span>
              <span className="text-fg">{m.name ?? m.initials}</span>
              <span className="num text-fg-3">{m.connections ? `${m.connections} · ${m.last_import ? fmtDate(m.last_import) : ""}` : "not uploaded"}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ReviewPanel({ matches }: { matches: NetworkMatch[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const [done, setDone] = useState<Set<string>>(new Set());
  const open = matches.filter((m) => !done.has(m.id));
  const cleanExact = open.filter((m) => m.exact && m.flags.length === 0);

  const review = async (ids: string[], status: "confirmed" | "rejected", key: string) => {
    setBusy(key);
    setError(null);
    try {
      await wg("network/matches/review", { body: { ids, status } });
      setDone((d) => new Set([...d, ...ids]));
      if (ids.length > 1) toast(`${ids.length} matches ${status}`);
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel
      title={`Matches to review${open.length ? ` (${open.length})` : ""}`}
      hint="A connection's listed company matched one of your accounts. Reject same-name companies and people who have left."
      action={
        cleanExact.length > 1 ? (
          <Button size="sm" loading={busy === "all"} onClick={() => review(cleanExact.map((m) => m.id), "confirmed", "all")} icon={<Check className="size-3.5" />}>
            Confirm {cleanExact.length} clear matches
          </Button>
        ) : undefined
      }
    >
      <ApiNotice error={error} className="mb-3" />
      {open.length === 0 ? (
        <EmptyState className="py-6" icon={<Check className="size-4" />} title="Nothing to review">
          New matches appear here after someone uploads connections.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {open.map((m) => (
            <li key={m.id} className="flex flex-wrap items-start gap-3 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {m.linkedin_url ? (
                    <a href={m.linkedin_url} target="_blank" rel="noopener noreferrer" className="text-[13.5px] font-[600] text-fg hover:underline">
                      {m.full_name}
                    </a>
                  ) : (
                    <span className="text-[13.5px] font-[600] text-fg">{m.full_name}</span>
                  )}
                  {m.title && <span className="text-[12.5px] text-fg-2">· {m.title}</span>}
                </div>
                <div className="mt-0.5 text-[12.5px] text-fg-2">
                  Listed company <span className="font-[600] text-fg">{m.company_listed}</span> →{" "}
                  <Link href={`/accounts/${m.account_id}`} className="font-[600] text-fg hover:underline">{m.account_name}</Link>
                  {m.known_by?.length ? <span className="text-fg-3"> · known by {m.known_by.join(", ")}</span> : null}
                </div>
                {m.flags.length > 0 && (
                  <ul className="mt-1 space-y-0.5">
                    {m.flags.map((f) => (
                      <li key={f} className="flex items-center gap-1 text-[12px] text-warn">
                        <AlertTriangle className="size-3 shrink-0" aria-hidden /> {f}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex shrink-0 gap-1.5">
                <Button size="sm" variant="ghost" loading={busy === `r${m.id}`} onClick={() => review([m.id], "rejected", `r${m.id}`)} icon={<X className="size-3.5" />}>
                  Not them
                </Button>
                <Button size="sm" loading={busy === `c${m.id}`} onClick={() => review([m.id], "confirmed", `c${m.id}`)} icon={<Check className="size-3.5" />}>
                  Confirm
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function NetworkPanel({ summary }: { summary: NetworkSummary }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [showNoPath, setShowNoPath] = useState(false);
  return (
    <Panel
      title="Warm paths by account"
      hint={`${summary.accounts.length} accounts with a path · ${summary.no_path.length} with none · ${summary.known_to_several} people known to more than one of you`}
    >
      {summary.accounts.length === 0 ? (
        <EmptyState className="py-6" icon={<Users className="size-4" />} title="No warm paths yet">
          Upload connections and confirm the matches to see who on the team knows someone at each account.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {summary.accounts.map((a) => (
            <li key={a.account_id} className="py-2.5">
              <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 text-left" onClick={() => setOpenId(openId === a.account_id ? null : a.account_id)} aria-expanded={openId === a.account_id}>
                <span className="text-[13.5px] font-[600] text-fg">{a.name}</span>
                <span className="num text-[12.5px] text-fg-2">
                  {a.total}
                  {a.per_member.map((m) => ` · ${m.initials} ${m.n}`).join("")}
                </span>
                <span className="ml-auto text-[12px] text-fg-3">{openId === a.account_id ? "Hide people" : "Top people"}</span>
              </button>
              {openId === a.account_id && (
                <ul className="mt-2 space-y-1.5 pl-1">
                  {a.top.map((p) => (
                    <li key={p.person_id} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px]">
                      {p.linkedin_url ? (
                        <a href={p.linkedin_url} target="_blank" rel="noopener noreferrer" className="font-[600] text-fg hover:underline">{p.full_name}</a>
                      ) : (
                        <span className="font-[600] text-fg">{p.full_name}</span>
                      )}
                      <span className="text-fg-2">{p.title}</span>
                      {p.seniority && <Chip tone="outline">{SENIORITY_LABEL[p.seniority]}</Chip>}
                      {p.technical && <Chip>Technical</Chip>}
                      {p.several && <Chip tone="ok">Known to {p.known_by.length}</Chip>}
                      <span className="text-fg-3">via {p.known_by.map((k) => k.name ?? k.initials).join(", ")}</span>
                    </li>
                  ))}
                  <li>
                    <Link href={`/accounts/${a.account_id}`} className="text-[12px] font-[600] text-fg-2 hover:text-fg">Open account →</Link>
                  </li>
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      {summary.no_path.length > 0 && (
        <div className="mt-4">
          <Button size="sm" variant="ghost" onClick={() => setShowNoPath(!showNoPath)}>
            {showNoPath ? "Hide" : "Show"} {summary.no_path.length} accounts with no path
          </Button>
          {showNoPath && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {summary.no_path.map((a) => (
                <Link key={a.id} href={`/accounts/${a.id}`} className="rounded-full border border-line px-2 py-0.5 text-[12px] text-fg-2 hover:text-fg">
                  {a.name}
                </Link>
              ))}
            </div>
          )}
          <p className="mt-2 text-[12px] text-fg-3">For these, use public signals and community routes instead of an intro.</p>
        </div>
      )}
    </Panel>
  );
}
