import Link from "next/link";
import { FileText } from "lucide-react";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { cn } from "@/lib/cn";

export type ByProblemRow = {
  id: string; title: string; stage: string; pain_id: string | null; fit: string | null;
  blog_url: string | null; blog_live: boolean; doc_url: string | null; doc_live: boolean; code_url: string | null; code_live: boolean;
  blog_title: string | null; repo_name: string | null; items: number; posts: Record<string, string>;
};
export type ByProblem = { cards: { card: string; label: string; platform: string; enabled: boolean }[]; problems: ByProblemRow[] };

type State = "none" | "draft" | "review" | "ready" | "live";
const STATE: Record<State, { label: string; dot: string }> = {
  none: { label: "Nothing yet", dot: "border border-line-strong bg-transparent" },
  draft: { label: "Draft", dot: "bg-surface-3 border border-line-strong" },
  review: { label: "In review", dot: "bg-warn" },
  ready: { label: "Ready or scheduled", dot: "bg-lift" },
  live: { label: "Live", dot: "bg-ok" },
};
const FROM_POST: Record<string, State> = { idea: "draft", draft: "draft", changes_needed: "review", in_review: "review", ready: "ready", scheduled: "ready", published: "live" };

/** Blog and GitHub carry the proof, so their state also counts the problem's linked URL (live or not). */
function cellState(row: ByProblemRow, card: string): State {
  const post = FROM_POST[row.posts[card] ?? ""] ?? "none";
  const link = card === "blog" ? [row.blog_url, row.blog_live] : card === "github" ? [row.code_url, row.code_live] : card === "docs" ? [row.doc_url, row.doc_live] : null;
  if (link?.[1]) return "live";
  if (link?.[0] && (post === "none" || post === "draft")) return "ready";
  return post;
}

/** The hub overview: one row per problem, one column per channel, so it's clear what each problem still needs. */
export function ByProblemMatrix({ data }: { data: ByProblem | null }) {
  const cols = (data?.cards ?? []).filter((c) => c.enabled || c.card === "blog" || c.card === "github");
  const ordered = [...cols.filter((c) => c.card === "blog"), ...cols.filter((c) => c.card === "github"), ...cols.filter((c) => c.card !== "blog" && c.card !== "github")];
  const rows = data?.problems ?? [];
  return (
    <Card className="overflow-hidden">
      <CardHeader
        eyebrow="By problem"
        title={rows.length ? `${rows.length} ${rows.length === 1 ? "problem" : "problems"}, what each still needs` : "Content by problem"}
        hint="Blog and GitHub use case first; posts on each channel point back to them."
      />
      {rows.length === 0 ? (
        <EmptyState icon={<FileText className="size-4" />} title="No problems with a page yet">
          After a Live run, each solved problem gets a page here with its blog, GitHub use case and posts.
        </EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto border-t border-line">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line">
                  <th scope="col" className="eyebrow px-4 py-2.5 font-[600]">
                    Problem
                  </th>
                  {ordered.map((c) => (
                    <th key={c.card} scope="col" className="px-1.5 py-2.5 text-center">
                      <Link href={`/content/${c.card}`} className="inline-flex flex-col items-center gap-1 text-[11px] font-[600] text-fg-3 hover:text-fg" title={c.label}>
                        <PlatformDot platform={c.platform} />
                        <span className="max-w-[64px] truncate">{c.card === "blog" ? "Blog" : c.card === "github" ? "GitHub" : c.label.replace(/ page$/, "")}</span>
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                    <td className="max-w-[300px] px-4 py-2.5">
                      <Link href={`/problems/${r.pain_id ?? r.id}`} className="block truncate font-[600] text-fg hover:underline">
                        {r.title}
                      </Link>
                      {r.items > 0 && <div className="text-[11.5px] text-fg-3">{r.items} issues behind it</div>}
                    </td>
                    {ordered.map((c) => {
                      const st = cellState(r, c.card);
                      return (
                        <td key={c.card} className="px-1.5 py-2.5 text-center">
                          <Link href={`/content/${c.card}`} className="inline-flex size-6 items-center justify-center rounded-full hover:bg-surface-3" title={`${c.label}: ${STATE[st].label}`}>
                            <span className={cn("size-2.5 rounded-full", STATE[st].dot)} aria-hidden />
                            <span className="sr-only">
                              {c.label}: {STATE[st].label}
                            </span>
                          </Link>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-3 border-t border-line px-4 py-2.5 text-[11.5px] text-fg-2">
            {(Object.keys(STATE) as State[]).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span className={cn("size-2 rounded-full", STATE[k].dot)} aria-hidden />
                {STATE[k].label}
              </span>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}
