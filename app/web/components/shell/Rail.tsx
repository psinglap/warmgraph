"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Activity, Building2, Check, ChevronsUpDown, Gauge, IdCard, LogOut, Map as MapIcon, Megaphone, Menu, Plus, Puzzle, Radio, Settings, Sun, TrendingUp, Users, X } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { signOutAction } from "@/app/actions";
import { wg } from "@/lib/client";
import { cn } from "@/lib/cn";
import { initials } from "@/lib/format";
import type { Me, Workspace } from "@/lib/types";
import type { MenuCounts, PageState } from "@/lib/types-run";
import { PlatformDot } from "@/components/ui/PlatformDot";
import { Brand } from "./Brand";
import { ThemeToggle } from "./ThemeToggle";

type Item = { href: string; label: string; icon: LucideIcon; page?: string };

const TOP: Item[] = [
  { href: "/run", label: "Live run", icon: Activity },
  { href: "/", label: "Today", icon: Sun },
  { href: "/signals", label: "Signals", icon: Radio },
];

/** Market map pages, in the order the Live run fills them. */
const MARKET: Item[] = [
  { href: "/profile", label: "Profile", icon: IdCard, page: "profile" },
  { href: "/competitors", label: "Competitor map", icon: MapIcon, page: "competitors" },
  { href: "/adoption", label: "Adoption", icon: TrendingUp, page: "adoption" },
  { href: "/benchmarks", label: "Benchmarks", icon: Gauge, page: "benchmarks" },
  { href: "/distribution", label: "Distribution", icon: Megaphone, page: "distribution" },
  { href: "/problems", label: "Problems", icon: Puzzle, page: "problems" },
  { href: "/people", label: "People", icon: Users, page: "people" },
  { href: "/accounts", label: "Companies", icon: Building2, page: "companies" },
];

/** Content hub channels, one menu entry each. Blog and Docs share the "web" colour. */
const CHANNELS: { card: string; label: string; platform: string }[] = [
  { card: "blog", label: "Blog", platform: "web" },
  { card: "docs", label: "Docs", platform: "web" },
  { card: "github", label: "GitHub", platform: "github" },
  { card: "linkedin", label: "LinkedIn", platform: "linkedin" },
  { card: "x", label: "X", platform: "x" },
  { card: "reddit", label: "Reddit", platform: "reddit" },
  { card: "hacker_news", label: "Hacker News", platform: "hacker_news" },
  { card: "stack_overflow", label: "Stack Overflow", platform: "stack_overflow" },
  { card: "devto", label: "dev.to", platform: "devto" },
  { card: "youtube", label: "YouTube", platform: "youtube" },
];

function isActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

const RUN_POLL_MS = 3000;

/** Small counts for the menu; quietly empty if the endpoint isn't there. While a live run is going it polls,
 *  so each page lights up (waiting → running → its count) as the agent that fills it finishes. */
function useMenuCounts(pathname: string) {
  const [counts, setCounts] = useState<MenuCounts | null>(null);
  const active = !!counts?.run_active;
  useEffect(() => {
    let alive = true;
    const load = () =>
      wg<MenuCounts>("run/menu")
        .then((c) => alive && setCounts(c))
        .catch(() => undefined);
    load();
    const t = active ? setInterval(load, RUN_POLL_MS) : undefined;
    return () => {
      alive = false;
      if (t) clearInterval(t);
    };
  }, [pathname, active]);
  return counts;
}

export function Rail({ me, current }: { me: Me; current: Workspace }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const counts = useMenuCounts(pathname);
  const close = () => setOpen(false);

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-line bg-bg/90 px-4 backdrop-blur lg:hidden">
        <Link href="/" aria-label="Warmgraph home">
          <Brand />
        </Link>
        <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" aria-expanded={open} className="rounded-[9px] p-2 text-fg-2 hover:bg-surface-2">
          <Menu className="size-5" />
        </button>
      </div>
      {open && <div className="fixed inset-0 z-40 bg-[rgba(20,10,25,0.3)] lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-rail flex-col border-r border-line bg-bg px-3 py-4 transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          open ? "translate-x-0 shadow-2xl" : "-translate-x-full",
        )}
        aria-label="Main navigation"
      >
        <div className="mb-4 flex items-center justify-between px-2">
          <Link href="/" aria-label="Warmgraph home">
            <Brand />
          </Link>
          <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="rounded-[8px] p-1 text-fg-3 hover:bg-surface-2 lg:hidden">
            <X className="size-4" />
          </button>
        </div>
        <WorkspaceSwitcher me={me} current={current} />
        <nav className="scroll-thin -mx-1 mt-4 min-h-0 flex-1 overflow-y-auto px-1 pb-3" aria-label="Sections">
          <div className="space-y-0.5">
            {TOP.map((it) => (
              <NavItem
                key={it.href}
                item={it}
                active={isActive(pathname, it.href)}
                onNavigate={close}
                badge={
                  it.href === "/run" && counts?.run_active ? (
                    <Pulse title="Run in progress" />
                  ) : it.href === "/signals" && counts?.pages?.signals?.status === "running" ? (
                    <Pulse title="Live signals agent running" />
                  ) : it.href === "/signals" ? (
                    <Count n={counts?.signals_new} label="new signals" />
                  ) : null
                }
              />
            ))}
          </div>

          <SectionLabel>Market map</SectionLabel>
          <div className="space-y-0.5">
            {MARKET.map((it) => {
              const st = it.page ? counts?.pages?.[it.page] : undefined;
              return <NavItem key={it.href} item={it} active={isActive(pathname, it.href)} onNavigate={close} badge={<PageBadge state={st} />} dim={st?.status === "waiting"} />;
            })}
          </div>

          <Link
            href="/content"
            onClick={close}
            aria-current={pathname === "/content" ? "page" : undefined}
            className={cn("eyebrow mt-5 mb-1 block rounded-[8px] px-2.5 py-1 transition-colors hover:text-fg", pathname === "/content" && "text-fg")}
          >
            <span className="flex items-center">
              Content hub
              {counts?.pages?.content?.status === "running" && <Pulse title="Content drafts agent running" />}
            </span>
          </Link>
          <div className="space-y-0.5">
            {CHANNELS.map((c) => {
              const href = `/content/${c.card}`;
              const active = isActive(pathname, href);
              return (
                <Link
                  key={c.card}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  onClick={close}
                  className={cn(
                    "flex h-8 items-center gap-2.5 rounded-[10px] px-2.5 text-[13px] font-[550] transition-colors",
                    active ? "bg-surface text-fg shadow-[0_1px_2px_rgba(50,15,60,.06)] ring-1 ring-line" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
                  )}
                >
                  <span className="flex size-4 items-center justify-center">
                    <PlatformDot platform={c.platform} />
                  </span>
                  {c.label}
                  <Count n={counts?.in_review?.[c.card]} label="in review" />
                </Link>
              );
            })}
          </div>

          <div className="mt-5 space-y-0.5 border-t border-line pt-3">
            <NavItem item={{ href: "/settings", label: "Settings", icon: Settings }} active={isActive(pathname, "/settings")} onNavigate={close} />
          </div>
        </nav>
        <div className="flex items-center gap-1 border-t border-line pt-3">
          <UserMenu me={me} />
          <ThemeToggle />
        </div>
      </aside>
    </>
  );
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <div className="eyebrow mt-5 mb-1 px-2.5 py-1">{children}</div>;
}

function Count({ n, label }: { n: number | undefined; label: string }) {
  if (!n) return null;
  return (
    <span className="num ml-auto rounded-full bg-surface-2 px-1.5 text-[11px] font-[600] leading-[18px] text-fg-2" title={`${n} ${label}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

function Pulse({ title }: { title: string }) {
  return (
    <span className="relative ml-auto flex size-2" title={title}>
      <span className="absolute inline-flex size-full animate-ping rounded-full bg-lift opacity-50" />
      <span className="relative inline-flex size-2 rounded-full bg-lift" />
    </span>
  );
}

/** A market page during a live run: hollow dot while its agent waits, pulse while it runs, then what it holds. */
function PageBadge({ state }: { state: PageState | undefined }) {
  if (!state) return null;
  if (state.status === "running") return <Pulse title="Agent running" />;
  if (state.status === "waiting") return <span className="ml-auto size-1.5 rounded-full border border-line-strong" title="Waiting for its agent" />;
  if (state.status === "done") {
    return state.n ? (
      <span className="num ml-auto rounded-full bg-[color-mix(in_srgb,var(--ok)_14%,transparent)] px-1.5 text-[11px] font-[650] leading-[18px] text-ok animate-[wg-fade-in_.5s_ease-out]" title={`${state.n} on this page`}>
        {state.n > 999 ? "999+" : state.n}
      </span>
    ) : (
      <Check className="ml-auto size-3.5 text-ok" aria-label="Done" />
    );
  }
  return null;
}

function NavItem({ item, active, onNavigate, badge, dim }: { item: Item; active: boolean; onNavigate: () => void; badge?: ReactNode; dim?: boolean }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={cn(
        "flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-[13.5px] font-[550] transition-colors",
        active ? "bg-surface text-fg shadow-[0_1px_2px_rgba(50,15,60,.06)] ring-1 ring-line" : "text-fg-2 hover:bg-surface-2 hover:text-fg",
        dim && !active && "opacity-60",
      )}
    >
      <Icon className={cn("size-4 shrink-0", active ? "text-fg" : "text-fg-3")} aria-hidden />
      <span className="min-w-0 truncate">{item.label}</span>
      {badge}
    </Link>
  );
}

function useClickAway(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, close]);
  return ref;
}

function WorkspaceSwitcher({ me, current }: { me: Me; current: Workspace }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const ref = useClickAway(open, () => setOpen(false));
  const choose = async (id: string) => {
    setOpen(false);
    if (id === current.id) return;
    await fetch("/api/workspace", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    router.push("/");
    router.refresh();
  };
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2.5 rounded-[10px] border border-line bg-surface px-2.5 py-2 text-left hover:border-line-strong"
      >
        <span className="flex size-6 items-center justify-center rounded-[7px] bg-surface-3 text-[11px] font-[700] text-fg-2">{initials(current.name)}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-[650] text-fg">{current.name}</span>
          <span className="block truncate text-[11px] text-fg-3">{current.website_url?.replace(/^https?:\/\//, "") ?? current.slug}</span>
        </span>
        <ChevronsUpDown className="size-3.5 text-fg-3" aria-hidden />
      </button>
      {open && (
        <div role="menu" className="card absolute left-0 right-0 top-full z-50 mt-1.5 p-1">
          <div className="eyebrow px-2 pb-1 pt-1.5">Workspaces</div>
          {me.workspaces.map((w) => (
            <button key={w.id} role="menuitem" type="button" onClick={() => choose(w.id)} className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] hover:bg-surface-2">
              <span className="min-w-0 flex-1 truncate">{w.name}</span>
              {w.id === current.id && <Check className="size-3.5 text-fg-2" aria-hidden />}
            </button>
          ))}
          <div className="my-1 border-t border-line" />
          <Link role="menuitem" href="/onboarding?new=1" className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
            <Plus className="size-3.5" aria-hidden /> New workspace
          </Link>
        </div>
      )}
    </div>
  );
}

function UserMenu({ me }: { me: Me }) {
  const [open, setOpen] = useState(false);
  const ref = useClickAway(open, () => setOpen(false));
  const name = me.user.name || me.user.email.split("@")[0];
  return (
    <div ref={ref} className="relative min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="flex w-full items-center gap-2 rounded-[10px] px-1.5 py-1.5 text-left hover:bg-surface-2"
      >
        {me.user.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={me.user.avatar_url} alt="" className="size-7 rounded-full" />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-full bg-surface-3 text-[11px] font-[700] text-fg-2">{initials(name)}</span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-[600] text-fg">{name}</span>
          <span className="block truncate text-[11px] text-fg-3">{me.user.email}</span>
        </span>
      </button>
      {open && (
        <div role="menu" className="card absolute bottom-full left-0 z-50 mb-1.5 w-52 p-1">
          <Link role="menuitem" href="/settings" className="flex items-center gap-2 rounded-[8px] px-2 py-1.5 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
            <Settings className="size-3.5" aria-hidden /> Settings
          </Link>
          <form action={signOutAction}>
            <button role="menuitem" type="submit" className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-left text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
              <LogOut className="size-3.5" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
