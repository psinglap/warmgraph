import type { Metadata } from "next";
import { ListeningSection } from "@/components/map/Listening";
import { ProfileSection } from "@/components/map/Profile";
import { PageHeader } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { MapData } from "@/lib/types-map";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage() {
  const { data, error } = await apiSafe<MapData>("/v1/map");
  return (
    <>
      <PageHeader eyebrow="Market map" title="Profile" sub="What the product is, who buys it, its claims and voice, and what to listen for. Written by the Live run's first agent; every other page builds on it." />
      {error || !data ? (
        <Notice tone="warn">{error ?? "Couldn't load the profile."}</Notice>
      ) : (
        <div className="space-y-5">
          <ProfileSection map={data} />
          <ListeningSection listening={data.listening} product={data.profile?.product_name || data.profile?.company_name || "the product"} />
        </div>
      )}
    </>
  );
}
