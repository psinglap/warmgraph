import Link from "next/link";
import { Pencil } from "lucide-react";
import type { Listening } from "@/lib/types-map";
import { Section } from "./Section";

const GROUP: Record<string, string> = { topic: "Topic", us: "Mentions of you", switching: "Switching from a competitor" };
const PLATFORM: Record<string, string> = { stack_overflow: "Stack Overflow tags", devto: "dev.to tags", reddit: "Subreddits" };

/** What the Live run listens for. Every later agent starts from this: signals match it, problems are patterns in those
 *  signals, and people and companies are the ones behind them. Edited in Signals → Tags. */
export function ListeningSection({ listening, product }: { listening?: Listening; product: string }) {
  const topics = listening?.topics ?? [];
  if (!topics.length && !listening?.platform_topics.length) return null;
  const byPlatform = new Map<string, string[]>();
  for (const t of listening?.platform_topics ?? []) byPlatform.set(t.platform, [...(byPlatform.get(t.platform) ?? []), t.topic]);
  return (
    <Section
      id="listening"
      eyebrow="What we listen for"
      title={
        topics.some((t) => t.group === "topic")
          ? `${topics.filter((t) => t.group === "topic").length} topics feed every page after this one`
          : "Listening topics are written on the next Live run"
      }
      sub={`Live signals match these phrases; problems are the patterns in those signals; people and companies are the ones behind them. Change them and the next run follows.`}
    >
      <div className="mb-4 flex justify-end">
        <Link href="/signals?tab=tags" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[12.5px] font-[600] text-fg-2 hover:border-line-strong hover:text-fg">
          <Pencil className="size-3.5" aria-hidden /> Edit in Signals → Tags
        </Link>
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {topics.map((t) => (
          <li key={t.id} className="rounded-[12px] border border-line bg-surface-2/50 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[13px] font-[650] text-fg">{t.name}</span>
              <span className="num shrink-0 text-[11.5px] text-fg-3" title="Live signals matched so far">
                {t.signals} signals
              </span>
            </div>
            {t.group !== "topic" && <div className="text-[11px] text-fg-3">{GROUP[t.group]}</div>}
            <div className="mt-2 flex flex-wrap gap-1">
              {t.phrases.slice(0, 6).map((ph) => (
                <span key={ph} className="rounded-full border border-line bg-surface px-2 py-px text-[11.5px] text-fg-2">
                  {ph}
                </span>
              ))}
              {t.phrases.length > 6 && <span className="text-[11.5px] text-fg-3">+{t.phrases.length - 6}</span>}
            </div>
          </li>
        ))}
      </ul>
      {(byPlatform.size > 0 || (listening?.category_terms.length ?? 0) > 0) && (
        <dl className="mt-4 grid gap-x-6 gap-y-2 text-[12.5px] sm:grid-cols-2">
          {[...byPlatform.entries()].map(([pl, list]) => (
            <div key={pl} className="flex gap-2">
              <dt className="shrink-0 font-[600] text-fg-2">{PLATFORM[pl] ?? pl}</dt>
              <dd className="text-fg-3">{list.join(", ")}</dd>
            </div>
          ))}
          {(listening?.category_terms.length ?? 0) > 0 && (
            <div className="flex gap-2">
              <dt className="shrink-0 font-[600] text-fg-2">Category terms</dt>
              <dd className="text-fg-3">{listening!.category_terms.join(", ")}</dd>
            </div>
          )}
        </dl>
      )}
      <p className="sr-only">Listening setup for {product}.</p>
    </Section>
  );
}
