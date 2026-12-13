import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { AccountsList } from "@/components/accounts/AccountsList";
import { AccountsActions } from "@/components/accounts/AccountsActions";
import { EventsTab } from "@/components/accounts/EventsTab";
import { FindFromSignals } from "@/components/accounts/FindFromSignals";
import { SourceChips } from "@/components/accounts/SourceChips";
import type { Attendee, EventRow } from "@/components/accounts/types";
import { apiSafe } from "@/lib/api";
import type { CompanyRow, CompanySource, SourceCounts } from "@/lib/types-companies";

export const metadata: Metadata = { title: "Companies" };

const SOURCES: CompanySource[] = ["all", "map", "signal", "event", "manual"];
const none = Promise.resolve({ data: null, error: null });

export default async function CompaniesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; source?: string; stage?: string; q?: string; network?: string }>;
}) {
  const sp = await searchParams;
  // ?tab=events is the old link to the events view.
  const source: CompanySource = sp.tab === "events" ? "event" : SOURCES.includes(sp.source as CompanySource) ? (sp.source as CompanySource) : "all";
  const network = sp.network === "has" || sp.network === "none" ? sp.network : "";
  const params = new URLSearchParams();
  if (sp.q) params.set("q", sp.q);
  if (network) params.set("network", network);
  if (source !== "all") params.set("source", source);
  const qs = params.size ? `?${params}` : "";

  const [rows, counts, events, attendees] = await Promise.all([
    apiSafe<CompanyRow[]>(`/v1/accounts${qs}`),
    apiSafe<SourceCounts>("/v1/accounts/sources"),
    source === "event" ? apiSafe<EventRow[]>("/v1/events") : none,
    source === "event" ? apiSafe<Attendee[]>("/v1/events/attendees?status=judged,queued") : none,
  ]);
  const eventsError = events.error ?? attendees.error;

  return (
    <>
      <PageHeader
        eyebrow="From live signals"
        title="Companies"
        sub="Target accounts: the companies behind the live signals, enriched from public sources, with why now, the problems they hit and who to reach."
        actions={
          <div className="flex flex-wrap items-start justify-end gap-2">
            <FindFromSignals />
            <AccountsActions />
          </div>
        }
      />
      <SourceChips source={source} counts={counts.data} />

      {source === "event" &&
        (eventsError ? (
          <Notice tone="warn" className="mt-5">{eventsError}</Notice>
        ) : (
          <section aria-label="Events and guests">
            <EventsTab events={(events.data as EventRow[] | null) ?? []} attendees={(attendees.data as Attendee[] | null) ?? []} />
            <h2 className="mb-1 mt-8 text-[15px] font-[650] text-fg">Companies from events</h2>
            <p className="text-[12.5px] text-fg-2">Guests you added, grouped by their company.</p>
          </section>
        ))}

      {rows.error ? (
        <Notice tone="warn" className="mt-5">{rows.error}</Notice>
      ) : (
        <AccountsList accounts={rows.data ?? []} stage={sp.stage ?? ""} q={sp.q ?? ""} network={network} source={source} />
      )}
    </>
  );
}
