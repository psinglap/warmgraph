import { CalendarClock, CheckCircle2, Link2Off, Lock } from "lucide-react";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { HubPost } from "@/lib/types-content";
import { gateLabel } from "./util";

export function PostCard({ post: p, onOpen }: { post: HubPost; onOpen: () => void }) {
  const when = p.status === "published" ? p.published_at : p.publish_at;
  const gated = Boolean(p.gate_asset_id || p.links_to);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="block w-full rounded-[12px] border border-line bg-surface p-3 text-left shadow-[0_1px_2px_rgba(50,15,60,.04)] transition-colors hover:border-line-strong"
    >
      <div className="flex items-center justify-between gap-2">
        <PlatformDot platform={p.platform} withLabel className="text-[11.5px]" />
        {p.metrics && (p.metrics.impressions || p.metrics.views) ? (
          <span className="num text-[11px] text-fg-3">{Math.max(p.metrics.impressions, p.metrics.views).toLocaleString()} reach</span>
        ) : null}
      </div>
      <div className="mt-1.5 line-clamp-2 text-[13px] font-[600] leading-snug text-fg">{p.title || `Untitled ${platformLabel(p.platform)} post`}</div>
      {p.topic_title && <div className="mt-1 truncate text-[11.5px] text-fg-3">{p.topic_title}</div>}
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11.5px]">
        {when ? (
          <span className="inline-flex items-center gap-1 text-fg-2">
            <CalendarClock className="size-3" aria-hidden /> {fmtDateTime(when)}
          </span>
        ) : p.due_date ? (
          <span className="inline-flex items-center gap-1 text-fg-2">
            <CalendarClock className="size-3" aria-hidden /> Due {fmtDate(p.due_date)}
          </span>
        ) : null}
        {p.status !== "published" &&
          (p.is_clear ? (
            gated && (
              <span className="inline-flex items-center gap-1 text-ok">
                <CheckCircle2 className="size-3" aria-hidden /> Link live
              </span>
            )
          ) : (
            <span className="inline-flex min-w-0 items-center gap-1 text-warn" title={gateLabel(p)}>
              <Lock className="size-3 shrink-0" aria-hidden /> <span className="truncate">{gateLabel(p)}</span>
            </span>
          ))}
        {p.link_ok === false && (
          <span className="inline-flex items-center gap-1 text-crit">
            <Link2Off className="size-3" aria-hidden /> Link broken
          </span>
        )}
      </div>
    </button>
  );
}
