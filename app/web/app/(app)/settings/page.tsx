import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/Card";
import { LinkTabs } from "@/components/ui/Tabs";
import { AiTab } from "@/components/settings/AiTab";
import { ApiTab } from "@/components/settings/ApiTab";
import { ApprovalsTab } from "@/components/settings/ApprovalsTab";
import { BrandTab } from "@/components/settings/BrandTab";
import { BrowserTab, type Device } from "@/components/settings/BrowserTab";
import { CompanyTab } from "@/components/settings/CompanyTab";
import { ConnectionsTab } from "@/components/settings/ConnectionsTab";
import { ImportTab } from "@/components/settings/ImportTab";
import { PlaybookTab } from "@/components/settings/PlaybookTab";
import { SchedulesTab } from "@/components/settings/SchedulesTab";
import { TeamTab } from "@/components/settings/TeamTab";
import { api } from "@/lib/api";
import type { ApiKey, Connection, PlaybookRule, Settings, Usage } from "@/lib/types";
import type { Brand, NetworkMatch, NetworkSummary, Profile } from "@/lib/types-brand";

export const metadata: Metadata = { title: "Settings" };

const TABS = [
  { key: "company", label: "Company" },
  { key: "brand", label: "Brand" },
  { key: "ai", label: "AI" },
  { key: "connections", label: "Connections" },
  { key: "playbook", label: "Playbook" },
  { key: "schedules", label: "Schedules" },
  { key: "approvals", label: "Approvals" },
  { key: "api", label: "API & MCP" },
  { key: "browser", label: "Browser" },
  { key: "import", label: "Import" },
  { key: "team", label: "Team" },
];

type ConnList = { connections: Connection[]; slack_destinations: { purpose: string; channel_id: string; channel_name: string | null }[]; available: string[] };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab: raw } = await searchParams;
  const tab = TABS.some((t) => t.key === raw) ? raw! : "company";
  const settings = await api<Settings>("/v1/settings");

  let body: React.ReactNode = null;
  switch (tab) {
    case "company":
      body = <CompanyTab settings={settings} profile={await api<Profile>("/v1/profile")} />;
      break;
    case "brand":
      body = <BrandTab brand={await api<Brand>("/v1/brand")} website={settings.website_url} />;
      break;
    case "ai":
      body = <AiTab settings={settings} usage={await api<Usage>("/v1/usage?days=30")} />;
      break;
    case "connections":
      body = <ConnectionsTab data={await api<ConnList>("/v1/connections")} />;
      break;
    case "playbook":
      body = <PlaybookTab rules={await api<PlaybookRule[]>("/v1/playbook")} />;
      break;
    case "schedules":
      body = <SchedulesTab schedules={settings.schedules} timezone={settings.timezone} />;
      break;
    case "approvals":
      body = <ApprovalsTab approvals={settings.approvals} />;
      break;
    case "api":
      body = <ApiTab keys={await api<ApiKey[]>("/v1/api-keys")} backendPath={process.env.WG_BACKEND_PATH ?? "/path/to/warmgraph-app/backend"} />;
      break;
    case "browser":
      body = <BrowserTab devices={await api<Device[]>("/v1/extension/devices")} apiUrl={process.env.API_URL ?? "http://localhost:8000"} />;
      break;
    case "import":
      body = <ImportTab network={await api<NetworkSummary>("/v1/network")} matches={await api<NetworkMatch[]>("/v1/network/matches")} />;
      break;
    case "team":
      body = <TeamTab members={settings.members} />;
      break;
  }

  return (
    <div>
      <PageHeader title="Settings" sub={`${settings.name} · ${settings.domain ?? settings.slug}`} />
      <LinkTabs className="mb-6" value={tab} items={TABS.map((t) => ({ ...t, href: `/settings?tab=${t.key}` }))} />
      {body}
    </div>
  );
}
