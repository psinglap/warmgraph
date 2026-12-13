"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Input } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import type { Connection } from "@/lib/types";

type Data = { connections: Connection[]; slack_destinations: { purpose: string; channel_id: string; channel_name: string | null }[]; available: string[] };

type Provider = { key: string; name: string; what: string; placeholder: string; secretLabel: string };

const GROUPS: { title: string; hint: string; providers: Provider[] }[] = [
  {
    title: "AI models (bring your own key)",
    hint: "Open-source models by default; add an Anthropic key any time to switch to Claude. Keys are encrypted and never shown again.",
    providers: [
      { key: "groq", name: "Groq", what: "Open-source models (gpt-oss-120b). Free tier; used by default.", placeholder: "gsk_…", secretLabel: "API key" },
      { key: "cerebras", name: "Cerebras", what: "Open-source models, very fast. Free tier; backup to Groq.", placeholder: "csk-…", secretLabel: "API key" },
      { key: "anthropic", name: "Anthropic", what: "Claude. Once added, Claude writes first and open models become the backup.", placeholder: "sk-ant-…", secretLabel: "API key" },
      { key: "openrouter", name: "OpenRouter", what: "One key for many model providers.", placeholder: "sk-or-…", secretLabel: "API key" },
    ],
  },
  {
    title: "Notifications",
    hint: "Where Warmgraph sends your morning, signals and live-today digests.",
    providers: [{ key: "slack", name: "Slack", what: "Post digests to a channel with a bot token.", placeholder: "xoxb-…", secretLabel: "Bot token" }],
  },
  {
    title: "Sources and publishing",
    hint: "More places to find conversations and publish posts.",
    providers: [
      { key: "devto", name: "dev.to", what: "Publish articles and read comments.", placeholder: "dev.to API key", secretLabel: "API key" },
      { key: "github", name: "GitHub", what: "Higher rate limits for issue and discussion search.", placeholder: "ghp_…", secretLabel: "Token" },
      { key: "youtube", name: "YouTube", what: "Search videos and comments.", placeholder: "YouTube Data API key", secretLabel: "API key" },
      { key: "composio", name: "Composio", what: "Publish to LinkedIn and X through Composio.", placeholder: "Composio API key", secretLabel: "API key" },
      { key: "bright_data", name: "Bright Data", what: "Reliable access to sites that block scrapers.", placeholder: "Bright Data token", secretLabel: "API token" },
      { key: "apify", name: "Apify", what: "Run scrapers for X and LinkedIn search.", placeholder: "apify_api_…", secretLabel: "API token" },
      { key: "apollo", name: "Apollo", what: "Find people and verified emails at accounts.", placeholder: "Apollo API key", secretLabel: "API key" },
    ],
  },
];

export function ConnectionsTab({ data }: { data: Data }) {
  const active = (p: string) => data.connections.filter((c) => c.provider === p && c.status !== "revoked");
  const gmail = active("gmail");
  return (
    <div className="space-y-7">
      <section>
        <div className="mb-3">
          <h2 className="text-[15px] font-[650]">Email</h2>
        </div>
        <div className="card flex flex-wrap items-center gap-3 px-5 py-4">
          <Mail className="size-4 text-fg-3" aria-hidden />
          <div className="min-w-0 flex-1">
            <div className="text-[13.5px] font-[650]">Gmail</div>
            <p className="text-[12.5px] text-fg-2">
              {gmail.length
                ? `Connected via Google sign-in as ${gmail[0].external_account_id ?? gmail[0].label}. Emails go from your own address.`
                : "Connected via Google sign-in. Sign out and continue with Google to let Warmgraph send and track emails from your address."}
            </p>
          </div>
          {gmail.length ? <ConnectedChip /> : <Chip tone="outline">Not connected</Chip>}
        </div>
      </section>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <div className="mb-3">
            <h2 className="text-[15px] font-[650]">{g.title}</h2>
            <p className="text-[12.5px] text-fg-2">{g.hint}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {g.providers.map((p) => (
              <ProviderCard key={p.key} provider={p} connections={active(p.key)} slackChannel={p.key === "slack" ? data.slack_destinations[0]?.channel_id : undefined} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function ConnectedChip() {
  return (
    <span className="inline-flex items-center gap-1 text-[12.5px] font-[600] text-ok">
      <Check className="size-3.5" aria-hidden /> Connected
    </span>
  );
}

function ProviderCard({ provider, connections, slackChannel }: { provider: Provider; connections: Connection[]; slackChannel?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [secret, setSecret] = useState("");
  const [channel, setChannel] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const conn = connections[0];
  const isSlack = provider.key === "slack";

  const connect = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy("connect");
    setError(null);
    try {
      await wg("connections", { body: { provider: provider.key, secret, label: null, slack_channel_id: isSlack ? channel || null : null } });
      toast(`${provider.name} connected`);
      setSecret("");
      setOpen(false);
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const disconnect = async () => {
    if (!conn || !confirm(`Disconnect ${provider.name}?`)) return;
    setBusy("remove");
    setError(null);
    try {
      await wg(`connections/${conn.id}`, { method: "DELETE" });
      toast(`${provider.name} disconnected`);
      router.refresh();
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  const sendDigest = async () => {
    setBusy("digest");
    setError(null);
    try {
      await wg("digests/morning", { method: "POST" });
      toast("Morning digest sent");
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card flex flex-col px-5 py-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="text-[13.5px] font-[650]">{provider.name}</div>
          <p className="text-[12.5px] text-fg-2">{provider.what}</p>
        </div>
        {conn ? (
          conn.status === "active" ? (
            <ConnectedChip />
          ) : (
            <Chip tone="warn">{conn.status === "expired" ? "Expired" : "Needs attention"}</Chip>
          )
        ) : null}
      </div>
      {conn && (
        <div className="mt-2 text-[12px] text-fg-3">
          {conn.is_byok ? "Your key" : "Connected"} · added {timeAgo(conn.created_at)}
          {isSlack && slackChannel ? ` · channel ${slackChannel}` : ""}
          {conn.last_error && <span className="block text-crit">{conn.last_error}</span>}
        </div>
      )}
      {open && (
        <form onSubmit={connect} className="mt-3 space-y-2">
          <Input type="password" autoComplete="off" aria-label={`${provider.name} ${provider.secretLabel}`} placeholder={provider.placeholder} value={secret} onChange={(e) => setSecret(e.target.value)} required autoFocus />
          {isSlack && <Input aria-label="Slack channel ID" placeholder="Channel ID, e.g. C0123ABCD" value={channel} onChange={(e) => setChannel(e.target.value)} />}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" type="submit" variant="primary" loading={busy === "connect"} disabled={!secret.trim()}>
              {conn ? "Replace" : "Connect"}
            </Button>
          </div>
        </form>
      )}
      <ApiNotice error={error} className="mt-3" />
      {!open && (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 pt-1">
          {isSlack && conn?.status === "active" && (
            <Button size="sm" variant="ghost" onClick={sendDigest} loading={busy === "digest"} icon={<Send className="size-3.5" />}>
              Send digest now
            </Button>
          )}
          {conn && (
            <Button size="sm" variant="ghost" onClick={disconnect} loading={busy === "remove"}>
              Disconnect
            </Button>
          )}
          <Button size="sm" variant={conn ? "secondary" : "primary"} onClick={() => setOpen(true)}>
            {conn ? "Replace key" : "Connect"}
          </Button>
        </div>
      )}
    </div>
  );
}
