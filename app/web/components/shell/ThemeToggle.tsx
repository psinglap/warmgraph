"use client";

import { Moon, Sun } from "lucide-react";

/** The icon follows [data-theme] via CSS, so there is no client state to sync and no flash. */
export function ThemeToggle() {
  const flip = () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    document.cookie = `wg_theme=${next}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <button
      type="button"
      onClick={flip}
      aria-label="Toggle light and dark theme"
      title="Toggle theme"
      className="inline-flex size-8 items-center justify-center rounded-[9px] text-fg-2 hover:bg-surface-2 hover:text-fg"
    >
      <Moon className="size-4 dark:hidden" aria-hidden />
      <Sun className="hidden size-4 dark:block" aria-hidden />
    </button>
  );
}
