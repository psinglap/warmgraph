"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Bot, Sparkles } from "lucide-react";
import { ApiNotice } from "@/components/ui/Notice";
import { Segmented } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { fmtNum } from "@/lib/format";
import type { Settings, Usage } from "@/lib/types";
import { Panel } from "./shared";

const WRITERS = [
  {
    key: "warmgraph",
    icon: Sparkles,
    title: "Warmgraph AI",
    body: "Warmgraph writes drafts, briefs and posts with the model key you connect (or ours on the managed plan). Usage shows below.",
  },
  {
    key: "my_claude",
    icon: Bot,
    title: "My Claude (MCP)",
    body: "Your own Claude reads signals and accounts through MCP and saves drafts back here. Warmgraph spends nothing on AI. Set up a key under API & MCP.",
  },
] as const;

const PROVIDER_NAME: Record<string, string> = {
  groq: "Groq", cerebras: "Cerebras", openrouter: "OpenRouter", ollama: "Ollama (local)", anthropic: "Anthropic",
};

function ActiveModel({ m }: { m: Settings["active_model"] }) {
  if (!m?.provider) {
    return (
      <p className="text-[12.5px] text-fg-2">
        No model connected yet. Add a free Groq or Cerebras key (open-source models) or an Anthropic key (Claude) in{" "}
        <a href="/settings?tab=connections" className="font-[600] text-fg underline underline-offset-2">Connections</a>.
        Signals are still found on rules alone.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong px-2.5 py-1 font-[600]">
        <span className={cn("size-1.5 rounded-full", m.open_source ? "bg-fg-3" : "bg-main")} aria-hidden />
        {m.open_source ? "Open-source" : "Claude"} · {m.model}
      </span>
      <span className="text-fg-3">
        via {PROVIDER_NAME[m.provider] ?? m.provider}
        {m.byok ? " with your key" : ""}.
        {m.open_source && !m.claude_connected && " Add an Anthropic key in Connections to switch to Claude instantly."}
      </span>
    </div>
  );
}

export function AiTab({ settings, usage }: { settings: Settings; usage: Usage }) {
  const router = useRouter();
  const toast = useToast();
  const [mode, setMode] = useState(settings.model_mode);
  const [writer, setWriter] = useState(settings.generation_mode);
  const [error, setError] = useState<NoticeError | null>(null);

  const patch = async (body: Record<string, string>, msg: string, undo: () => void) => {
    setError(null);
    try {
      await wg("settings", { method: "PATCH", body });
      toast(msg);
      router.refresh();
    } catch (e) {
      undo();
      setError(toNotice(e));
    }
  };

  return (
    <div className="space-y-5">
      <ApiNotice error={error} />
      <Panel title="Who writes drafts" hint="Pick one. You can switch any time; existing drafts stay.">
        <div role="radiogroup" aria-label="Who writes drafts" className="grid gap-3 md:grid-cols-2">
          {WRITERS.map((w) => {
            const active = writer === w.key;
            const Icon = w.icon;
            return (
              <button
                key={w.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => {
                  if (active) return;
                  const prev = writer;
                  setWriter(w.key);
                  patch({ generation_mode: w.key }, `${w.title} now writes drafts`, () => setWriter(prev));
                }}
                className={cn(
                  "rounded-[12px] border p-4 text-left transition-colors",
                  active ? "border-main bg-surface-2/60 ring-1 ring-main" : "border-line-strong hover:bg-surface-2/40",
                )}
              >
                <div className="flex items-center gap-2">
                  <Icon className={cn("size-4", active ? "text-fg" : "text-fg-3")} aria-hidden />
                  <span className="text-[13.5px] font-[650]">{w.title}</span>
                  {active && <span className="ml-auto text-[11.5px] font-[600] text-fg-2">Selected</span>}
                </div>
                <p className="mt-1.5 text-[12.5px] text-fg-2">{w.body}</p>
              </button>
            );
          })}
        </div>
      </Panel>

      <Panel
        title="Model quality"
        hint="Economy uses fast, low-cost models for routine work. Quality uses stronger models for drafts and posts."
        action={
          <Segmented
            value={mode}
            onChange={(k) => {
              const prev = mode;
              setMode(k as Settings["model_mode"]);
              patch({ model_mode: k }, k === "quality" ? "Using Quality models" : "Using Economy models", () => setMode(prev));
            }}
            items={[
              { key: "economy", label: "Economy" },
              { key: "quality", label: "Quality" },
            ]}
          />
        }
      >
        <ActiveModel m={settings.active_model} />
      </Panel>

      <Panel title="Usage, last 30 days" hint="AI calls Warmgraph made for this workspace." action={<div className="num text-[20px] font-[700]">${Number(usage.total_usd ?? 0).toFixed(2)}</div>}>
        {!usage.by_task.length ? (
          <p className="text-[13px] text-fg-2">No AI usage yet. Costs show here once Warmgraph writes drafts with a connected model.</p>
        ) : (
          <div className="-mx-5 overflow-x-auto scroll-thin">
            <table className="w-full min-w-[560px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] text-fg-3">
                  <th className="px-5 py-2 font-[600]">Task</th>
                  <th className="px-3 py-2 font-[600]">Model</th>
                  <th className="px-3 py-2 text-right font-[600]">Calls</th>
                  <th className="px-3 py-2 text-right font-[600]">Tokens in / out</th>
                  <th className="px-5 py-2 text-right font-[600]">Cost</th>
                </tr>
              </thead>
              <tbody>
                {usage.by_task.map((u) => (
                  <tr key={`${u.task}-${u.model}`} className="border-b border-line last:border-0">
                    <td className="px-5 py-2.5 font-[550]">{u.task.replace(/_/g, " ")}</td>
                    <td className="px-3 py-2.5 text-fg-2">
                      {u.model}
                      {u.byok && <span className="ml-1.5 text-[11px] text-fg-3">your key</span>}
                    </td>
                    <td className="num px-3 py-2.5 text-right">{u.calls}</td>
                    <td className="num px-3 py-2.5 text-right text-fg-2">
                      {fmtNum(u.input_tokens)} / {fmtNum(u.output_tokens)}
                    </td>
                    <td className="num px-5 py-2.5 text-right">${Number(u.cost_usd).toFixed(4)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
