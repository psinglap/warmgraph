"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Megaphone, Pencil, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Chip, FilterChip, type Tone } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { fmtNum, timeAgo } from "@/lib/format";
import type { ChannelStatus, DistChannel, DistributionPayload } from "@/lib/types-market";

const GROUPS: { key: string; label: string; hint: string; families: string[] }[] = [
  { key: "listings", label: "Listings & directories", hint: "Where similar products and competitors are listed. List the product here too.", families: ["directory", "marketplace"] },
  { key: "community", label: "Communities", hint: "Subreddits, forums, Discord/Slack groups, Q&A tags.", families: ["community"] },
  { key: "social", label: "Social", hint: "Platforms where the audience follows people and companies.", families: ["social"] },
  { key: "newsletter", label: "Newsletters", hint: "", families: ["newsletter"] },
  { key: "podcast", label: "Podcasts", hint: "", families: ["podcast"] },
  { key: "event", label: "Events", hint: "Conferences and meetups, with CFPs.", families: ["event"] },
  { key: "other", label: "Media, analysts and creators", hint: "", families: ["media", "analyst", "creator", "answer_engine"] },
];

const KIND: Record<string, string> = {
  directory: "Directory", marketplace: "Marketplace", awesome_list: "Awesome list", integration: "Integration directory",
  comparison: "Comparison site", launch: "Launch site", review: "Review site", registry: "Package registry",
};

const STATUS: { key: ChannelStatus; label: string; tone: Tone }[] = [
  { key: "suggested", label: "Suggested", tone: "outline" },
  { key: "in_progress", label: "In progress", tone: "lift" },
  { key: "listed", label: "Listed", tone: "ok" },
  { key: "skipped", label: "Skipped", tone: "neutral" },
];

const HELD: Record<string, string> = { neutral: "Neutral", competitor: "Competitor-owned", us: "Ours" };

export function DistributionView({ data }: { data: DistributionPayload }) {
  const router = useRouter();
  const toast = useToast();
  const [channels, setChannels] = useState(data.channels);
  const [status, setStatus] = useState<ChannelStatus | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);
  const product = data.product || "the product";
  const running = data.run?.status === "running" || data.run?.status === "queued";

  const findMore = async () => {
    setBusy(true);
    setError(null);
    try {
      await wg("map/runs", { body: { phases: ["distribution"] } });
      toast("Searching for listing platforms and channels. This takes a few minutes; your statuses are kept.");
      router.refresh();
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(false);
    }
  };

  const update = (c: DistChannel) => setChannels((all) => all.map((x) => (x.id === c.id ? c : x)));
  const shown = channels.filter((c) => !status || c.status === status);
  const count = (s: ChannelStatus) => channels.filter((c) => c.status === s).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <FilterChip active={!status} onClick={() => setStatus("")} count={channels.length}>
          All
        </FilterChip>
        {STATUS.map((s) => (
          <FilterChip key={s.key} active={status === s.key} onClick={() => setStatus(s.key)} count={count(s.key)}>
            {s.label}
          </FilterChip>
        ))}
        <div className="flex items-center gap-2 sm:ml-auto">
          {data.run?.finished_at && !running && <span className="text-[12px] text-fg-3">Last searched {timeAgo(data.run.finished_at)}</span>}
          <Button variant="primary" icon={<RefreshCw className={cn("size-3.5", running && "animate-spin")} />} loading={busy} disabled={running} onClick={findMore}>
            {running ? "Searching…" : "Find more"}
          </Button>
        </div>
      </div>
      <ApiNotice error={error} />
      {data.run?.status === "failed" && data.run.error && <Notice tone="warn">The last search stopped: {data.run.error}</Notice>}

      {channels.length === 0 ? (
        <Card>
          <EmptyState icon={<Megaphone className="size-4" />} title="No platforms yet" action={<Button variant="primary" loading={busy} onClick={findMore}>Find platforms</Button>}>
            Finds directories, marketplaces, awesome-lists, integration and comparison sites where products like {product} are listed, plus the communities, newsletters and events where its users are.
          </EmptyState>
        </Card>
      ) : (
        GROUPS.map((g) => {
          const rows = shown.filter((c) => g.families.includes(c.family));
          if (!rows.length) return null;
          const listing = g.key === "listings";
          return (
            <Card key={g.key} className="overflow-hidden">
              <CardHeader title={<span>{g.label} <span className="num ml-1 text-[13px] font-[450] text-fg-3">{rows.length}</span></span>} hint={g.hint || undefined} />
              <div className="overflow-x-auto border-t border-line">
                <table className="w-full min-w-[1000px] text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line">
                      {["Platform", "Audience", "Held by", "Rules and disclosure", listing ? "Competitors listed" : "Best format", "Recommended action", "Status"].map((h) => (
                        <th key={h} scope="col" className="eyebrow px-4 py-2.5 font-[600]">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((c) => (
                      <Row key={c.id} c={c} listing={listing} onChange={update} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
}

function Row({ c, listing, onChange }: { c: DistChannel; listing: boolean; onChange: (c: DistChannel) => void }) {
  const toast = useToast();
  const [editUrl, setEditUrl] = useState(false);
  const [url, setUrl] = useState(c.listed_url ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async (body: Partial<Pick<DistChannel, "status" | "listed_url">>, msg: string) => {
    setBusy(true);
    setError(null);
    try {
      const r = await wg<DistChannel>(`market/distribution/${c.id}`, { method: "PATCH", body });
      onChange(r);
      toast(msg);
      setEditUrl(false);
    } catch (e) {
      setError(toNotice(e).message);
    } finally {
      setBusy(false);
    }
  };

  const audience = c.audience_size ? fmtNum(c.audience_size) : c.audience_text && c.audience_text !== "not found" ? c.audience_text : null;
  return (
    <tr className={cn("border-b border-line align-top last:border-0 hover:bg-surface-2", c.status === "skipped" && "opacity-60")}>
      <td className="max-w-[240px] px-4 py-3">
        {c.url ? (
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="font-[600] text-fg hover:underline">
            {c.name}
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
        ) : (
          <span className="font-[600] text-fg">{c.name}</span>
        )}
        <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[12px] text-fg-3">
          {c.listing_kind && <span>{KIND[c.listing_kind] ?? c.listing_kind}</span>}
          {c.region && <span>· {c.region}</span>}
          {c.relevance && <span>· {c.relevance === "H" ? "High" : c.relevance === "M" ? "Medium" : "Low"} relevance</span>}
        </div>
      </td>
      <td className="num px-4 py-3 text-fg-2">{audience ?? <span className="text-fg-3">–</span>}</td>
      <td className="px-4 py-3 text-fg-2">
        {c.held_by === "competitor" ? <Chip tone="warn">{c.held_by_competitor ? `${c.held_by_competitor}'s` : "Competitor-owned"}</Chip> : HELD[c.held_by ?? "neutral"]}
      </td>
      <td className="max-w-[240px] px-4 py-3 text-[12.5px] text-fg-2">
        {c.disclosure_required && (
          <Chip tone="lift" className="mb-1">
            Disclose who you work for
          </Chip>
        )}
        <div className="line-clamp-3" title={c.rules_text ?? undefined}>
          {c.rules_text && c.rules_text !== "not found" ? c.rules_text : <span className="text-fg-3">No published rules found</span>}
        </div>
        {c.cost_note && <div className="mt-0.5 text-[12px] text-fg-3">Cost: {c.cost_note}</div>}
      </td>
      <td className="max-w-[220px] px-4 py-3">
        {listing ? (
          c.listing_evidence.length ? (
            <div className="flex flex-wrap gap-1">
              {c.listing_evidence.map((e) => (
                <a key={e.competitor} href={e.url} target="_blank" rel="noopener noreferrer" title={`${e.competitor}'s listing`} className="inline-flex h-6 items-center rounded-full border border-line-strong px-2 text-[11.5px] font-[600] text-fg-2 hover:border-fg-3 hover:text-fg">
                  {e.competitor} ↗<span className="sr-only"> (opens in a new tab)</span>
                </a>
              ))}
            </div>
          ) : c.competitors_listed.length ? (
            <span className="text-[12.5px] text-fg-2">{c.competitors_listed.join(", ")}</span>
          ) : (
            <span className="text-[12px] text-fg-3">None seen</span>
          )
        ) : (
          <span className="text-[12.5px] text-fg-2">{[c.best_format, c.cadence].filter(Boolean).join(" · ") || "–"}</span>
        )}
      </td>
      <td className="max-w-[200px] px-4 py-3">
        <div className="font-[600] text-fg">{c.action || (listing ? "List here" : "Post")}</div>
        {c.listing_url && (
          <a href={c.listing_url} target="_blank" rel="noopener noreferrer" className="text-[12px] text-fg-2 hover:text-fg hover:underline">
            Where to submit ↗<span className="sr-only"> (opens in a new tab)</span>
          </a>
        )}
      </td>
      <td className="w-[210px] px-4 py-3">
        <label className="sr-only" htmlFor={`st-${c.id}`}>
          Status for {c.name}
        </label>
        <Select
          id={`st-${c.id}`}
          className="h-8 w-40 text-[12.5px]"
          value={c.status}
          disabled={busy}
          onChange={(e) => {
            const s = e.target.value as ChannelStatus;
            save({ status: s }, `${c.name}: ${STATUS.find((x) => x.key === s)?.label}`);
            if (s === "listed" && !c.listed_url) setEditUrl(true);
          }}
        >
          {STATUS.map((s) => (
            <option key={s.key} value={s.key}>
              {s.label}
            </option>
          ))}
        </Select>
        {c.status === "listed" && !editUrl && (
          <div className="mt-1 flex items-center gap-1 text-[12px]">
            {c.listed_url ? (
              <a href={c.listed_url} target="_blank" rel="noopener noreferrer" className="truncate text-ok hover:underline">
                Our listing ↗
              </a>
            ) : (
              <span className="text-fg-3">Add our listing URL</span>
            )}
            <button type="button" onClick={() => setEditUrl(true)} aria-label={`Edit our listing URL on ${c.name}`} className="rounded p-0.5 text-fg-3 hover:text-fg">
              <Pencil className="size-3" />
            </button>
          </div>
        )}
        {editUrl && (
          <form
            className="mt-1.5 flex gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              save({ listed_url: url.trim() }, "Listing URL saved");
            }}
          >
            <Input aria-label={`Our listing URL on ${c.name}`} className="h-8 text-[12.5px]" placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />
            <Button size="sm" type="submit" loading={busy}>
              Save
            </Button>
          </form>
        )}
        {error && <div className="mt-1 text-[12px] text-crit">{error}</div>}
      </td>
    </tr>
  );
}
