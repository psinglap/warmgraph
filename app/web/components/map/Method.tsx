import { Chip } from "@/components/ui/Chip";
import { timeAgo } from "@/lib/format";
import type { MapData } from "@/lib/types-map";
import { PHASES } from "./RunBar";
import { Section } from "./Section";
import { label } from "./util";

export function MethodSection({ map }: { map: MapData }) {
  const run = map.run;
  const untraceable = map.tiles.filter((t) => !t.traceable);
  return (
    <Section id="method" eyebrow="How it was built" title="Each part is researched from public sources, with its gaps listed">
      {!run ? (
        <p className="text-[13px] text-fg-2">No research run yet. Use Build map above.</p>
      ) : (
        <ul className="divide-y divide-line">
          {PHASES.map((ph) => {
            const p = run.phases.find((x) => x.phase === ph.key);
            const c = p?.counts ?? {};
            const facts = [
              c.saved != null ? `${c.saved} saved` : null,
              p?.searches ? `${p.searches} searches` : null,
              c.api_calls ? `${c.api_calls} API calls` : null,
              p?.raw_pulls ? `${p.raw_pulls} raw pulls kept` : null,
            ].filter(Boolean);
            return (
              <li key={ph.key} className="grid gap-x-4 gap-y-1 py-2.5 text-[13px] sm:grid-cols-[150px_90px_1fr]">
                <span className="font-[600]">
                  <span className="num mr-1.5 text-fg-3">{String(ph.no).padStart(2, "0")}</span>
                  {ph.label}
                </span>
                <span>
                  <Chip tone={p?.status === "done" ? "ok" : p?.status === "failed" ? "crit" : p?.status === "running" ? "lift" : "neutral"}>{p ? label(p.status) : "Not run"}</Chip>
                </span>
                <span className="min-w-0 text-[12.5px] text-fg-2">
                  {facts.length > 0 && <span className="num">{facts.join(" · ")}</span>}
                  {p?.gaps && <span className="block text-fg-3">Gaps: {p.gaps}</span>}
                  {p?.error && <span className="block text-crit">{p.error}</span>}
                </span>
              </li>
            );
          })}
          {untraceable.length > 0 && (
            <li className="py-2.5 text-[12.5px] text-fg-2">
              <span className="font-[600] text-fg">Kept out of the tiles (no traceable source): </span>
              {untraceable.map((t) => `${t.value} ${t.metric}`).join(" · ")}
            </li>
          )}
          <li className="pt-2.5 text-[12px] text-fg-3">
            Started {timeAgo(run.started_at)}
            {run.finished_at ? ` · finished ${timeAgo(run.finished_at)}` : ""}. Problem counts come from keyword matching, so they are floors.
          </li>
        </ul>
      )}
    </Section>
  );
}
