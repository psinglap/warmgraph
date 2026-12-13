import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChannelView } from "@/components/content/channel/ChannelView";
import { CARD_LABEL } from "@/components/content/util";
import { Notice } from "@/components/ui/Notice";
import { apiSafe } from "@/lib/api";
import type { Asset } from "@/lib/types";
import type { CardKey, ChannelDashboard, Topic } from "@/lib/types-content";

const CHANNELS = Object.keys(CARD_LABEL) as CardKey[];

export async function generateMetadata({ params }: { params: Promise<{ channel: string }> }): Promise<Metadata> {
  const { channel } = await params;
  return { title: CARD_LABEL[channel as CardKey] ?? "Content" };
}

export default async function ChannelPage({ params, searchParams }: { params: Promise<{ channel: string }>; searchParams: Promise<{ post?: string }> }) {
  const [{ channel }, sp] = await Promise.all([params, searchParams]);
  if (!CHANNELS.includes(channel as CardKey)) notFound();
  const [dash, topics, assets] = await Promise.all([
    apiSafe<ChannelDashboard>(`/v1/hub/platforms/${channel}/dashboard`),
    apiSafe<Topic[]>("/v1/hub/topics"),
    apiSafe<Asset[]>("/v1/assets"),
  ]);
  if (!dash.data) return <Notice tone="warn">{dash.error ?? "This channel couldn't load. Try again."}</Notice>;
  return (
    <>
      {(topics.error || assets.error) && <Notice tone="warn" className="mb-4">{topics.error ?? assets.error}</Notice>}
      <ChannelView key={channel} dash={dash.data} topics={topics.data ?? []} assets={assets.data ?? []} openPostId={sp.post ?? null} />
    </>
  );
}
