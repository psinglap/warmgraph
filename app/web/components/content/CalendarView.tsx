"use client";

import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { cn } from "@/lib/cn";
import { platformColor } from "@/lib/platforms";
import type { Post } from "@/lib/types";
import { postDate } from "./util";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const key = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;

export function CalendarView({ posts, onOpen }: { posts: Post[]; onOpen: (p: Post) => void }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const byDay = useMemo(() => {
    const m = new Map<string, Post[]>();
    for (const p of posts) {
      const d = postDate(p);
      if (!d) continue;
      const k = key(new Date(d));
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return m;
  }, [posts]);

  const days = useMemo(() => {
    const start = new Date(month);
    const offset = (start.getDay() + 6) % 7;
    start.setDate(1 - offset);
    const cells: Date[] = [];
    for (let i = 0; i < 42; i++) cells.push(new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
    return cells.slice(0, cells[35].getMonth() === month.getMonth() ? 42 : 35);
  }, [month]);

  const todayKey = key(new Date());
  const undated = posts.filter((p) => !postDate(p) && p.status !== "published").length;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3">
        <h2 className="text-[15px] font-[650]">{month.toLocaleDateString("en-US", { month: "long", year: "numeric" })}</h2>
        <div className="flex items-center gap-1">
          {undated > 0 && <span className="mr-2 text-[12px] text-fg-3">{undated} posts without a date</span>}
          <IconButton label="Previous month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}>
            <ChevronLeft className="size-4" />
          </IconButton>
          <button type="button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="rounded-[8px] px-2 py-1 text-[12.5px] font-[600] text-fg-2 hover:bg-surface-2">
            Today
          </button>
          <IconButton label="Next month" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}>
            <ChevronRight className="size-4" />
          </IconButton>
        </div>
      </div>
      <div className="overflow-x-auto">
        <div className="grid min-w-[700px] grid-cols-7 border-t border-line">
          {DOW.map((d) => (
            <div key={d} className="eyebrow border-b border-line px-2 py-1.5">
              {d}
            </div>
          ))}
          {days.map((d) => {
            const items = byDay.get(key(d)) ?? [];
            const inMonth = d.getMonth() === month.getMonth();
            return (
              <div key={key(d)} className={cn("min-h-[104px] border-b border-r border-line p-1.5 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-surface-2/60")}>
                <div className={cn("mb-1 flex size-6 items-center justify-center rounded-full text-[11.5px] num", key(d) === todayKey ? "bg-main text-on-main font-[700]" : inMonth ? "text-fg-2" : "text-fg-3")}>
                  {d.getDate()}
                </div>
                <div className="space-y-1">
                  {items.slice(0, 3).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onOpen(p)}
                      title={p.title}
                      className={cn("flex w-full items-center gap-1.5 rounded-[6px] px-1.5 py-0.5 text-left text-[11.5px] hover:bg-surface-3", p.status === "published" ? "text-fg-3" : "text-fg")}
                    >
                      <span className="size-1.5 shrink-0 rounded-full" style={{ background: platformColor(p.platform) }} aria-hidden />
                      <span className="truncate">{p.title}</span>
                    </button>
                  ))}
                  {items.length > 3 && <div className="px-1.5 text-[11px] text-fg-3">+{items.length - 3} more</div>}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
