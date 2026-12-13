"use client";

import { useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/cn";
import { Chip } from "./Chip";

/** Type and press Enter (or comma) to add. Backspace on empty removes the last chip. */
export function ChipInput({ value, onChange, placeholder = "Type and press Enter", id, className, label }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string; id?: string; className?: string; label?: string }) {
  const [draft, setDraft] = useState("");
  const add = (raw: string) => {
    const items = raw.split(",").map((s) => s.trim()).filter(Boolean);
    if (!items.length) return;
    const next = [...value];
    for (const it of items) if (!next.some((v) => v.toLowerCase() === it.toLowerCase())) next.push(it);
    onChange(next);
    setDraft("");
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      add(draft);
    } else if (e.key === "Backspace" && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  return (
    <div className={cn("flex min-h-9 flex-wrap items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-2 py-1.5 focus-within:border-fg-3", className)}>
      {value.map((v) => (
        <Chip key={v} onRemove={() => onChange(value.filter((x) => x !== v))}>
          {v}
        </Chip>
      ))}
      <input
        id={id}
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={onKey}
        onBlur={() => add(draft)}
        placeholder={value.length ? "" : placeholder}
        className="min-w-24 flex-1 bg-transparent px-1 text-[13px] text-fg placeholder:text-fg-3 focus:outline-none"
      />
    </div>
  );
}
