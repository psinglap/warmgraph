export function fmtNum(n: number | null | undefined): string {
  if (n == null) return "–";
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
  if (Math.abs(n) >= 10_000) return `${Math.round(n / 1000)}k`;
  if (Math.abs(n) >= 1_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(n);
}

export function fmtDate(d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }): string {
  if (!d) return "";
  const date = new Date(d.length === 10 ? `${d}T12:00:00` : d);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", opts);
}

export function fmtTime(d: string | null | undefined): string {
  if (!d) return "";
  const date = new Date(d);
  return date.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function fmtDateTime(d: string | null | undefined): string {
  if (!d) return "";
  return `${fmtDate(d)} · ${fmtTime(d)}`;
}

export function timeAgo(d: string | null | undefined, now: number = Date.now()): string {
  if (!d) return "";
  const t = new Date(d).getTime();
  if (Number.isNaN(t)) return "";
  const s = Math.round((now - t) / 1000);
  if (s < 0) {
    const f = -s;
    if (f < 3600) return `in ${Math.max(1, Math.round(f / 60))}m`;
    if (f < 86400) return `in ${Math.round(f / 3600)}h`;
    return `in ${Math.round(f / 86400)}d`;
  }
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)}d ago`;
  return fmtDate(d);
}

export function greeting(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

/** "30 6 * * *" → "Daily at 6:30". Covers the shapes Warmgraph uses; falls back to the raw expression. */
export function humanCron(cron: string): string {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) return cron;
  const [min, hour, dom, mon, dow] = parts;
  const t = (h: string, m: string) => `${Number(h)}:${m.padStart(2, "0")}`;
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  if (dom === "*" && mon === "*") {
    if (/^\*\/\d+$/.test(hour) && /^\d+$/.test(min)) {
      const n = Number(hour.slice(2));
      return Number(min) === 0 ? `Every ${n} hours` : `Every ${n} hours at :${min.padStart(2, "0")}`;
    }
    if (/^\*\/\d+$/.test(min) && hour === "*") return `Every ${min.slice(2)} minutes`;
    if (/^\d+$/.test(min) && hour === "*") return `Hourly at :${min.padStart(2, "0")}`;
    if (/^\d+$/.test(min) && /^\d+(,\d+)*$/.test(hour)) {
      const times = hour.split(",").map((h) => t(h, min));
      const when = times.length === 1 ? `at ${times[0]}` : `at ${times.slice(0, -1).join(", ")} and ${times[times.length - 1]}`;
      if (dow === "*") return `Daily ${when}`;
      if (dow === "1-5") return `Weekdays ${when}`;
      if (/^\d$/.test(dow)) return `${days[Number(dow) % 7]}s ${when}`;
    }
  }
  return cron;
}

export const JOB_LABELS: Record<string, { label: string; hint: string }> = {
  signals_daily: { label: "Find signals", hint: "Scan every platform for conversations worth joining" },
  stats_daily: { label: "Collect stats", hint: "Pull impressions and reactions for live posts" },
  posting: { label: "Publish scheduled posts", hint: "Post what is ready and scheduled" },
  live_today: { label: "Live today digest", hint: "Evening summary of what went live" },
  gmail_sync: { label: "Sync Gmail", hint: "Match replies to accounts" },
  outreach_daily: { label: "Outreach drafts", hint: "Prepare drafts for accounts to reach" },
  map_phase: { label: "Market map", hint: "Refresh market research" },
  asset_check: { label: "Check go-live gates", hint: "See whether linked blogs and docs are live yet" },
  threads_daily: { label: "Problem threads", hint: "Add new conversations about each problem to its threads" },
  golive_check: { label: "Go-live check", hint: "Check each problem's blog, doc and code links and move threads to review when live" },
};

export function initials(name: string | null | undefined, fallback = "?"): string {
  if (!name) return fallback;
  const parts = name.trim().split(/[\s@._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || fallback;
}
