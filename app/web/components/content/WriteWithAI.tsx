"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { platformLabel } from "@/lib/platforms";
import type { Asset, SignalList } from "@/lib/types";
import type { HubPost, LinksTo, Topic } from "@/lib/types-content";
import { LINKS_TO_LABEL, POST_PLATFORMS } from "./util";

const WHAT_YOU_GET: Record<string, string> = {
  linkedin: "Two hooks, the post with character counts, and a version with the links in the first comment.",
  x: "Two openers and a thread, every post counted (links count as 23).",
  reddit: "Two titles and a post with a disclosure line, an honest limit and a question.",
  hacker_news: "Two titles, the first comment, and a prefilled link to submit it yourself.",
  stack_overflow: "A research brief. You write, test and post the answer yourself.",
  devto: "Two titles and a hands-on cross-post with front matter and the canonical link.",
  hashnode: "Two titles and a hands-on cross-post with the canonical link.",
  youtube: "Two titles and a description. You add the chapters from the transcript.",
  github: "Two titles and a README section.",
  web: "Title options, a subtitle and a blog outline.",
};

export function WriteWithAI({
  open, onClose, topics, assets, onCreated, topicId, platform: initialPlatform,
}: { open: boolean; onClose: () => void; topics: Topic[]; assets: Asset[]; onCreated: (p: HubPost) => void; topicId?: string; platform?: string }) {
  const [platform, setPlatform] = useState(initialPlatform ?? "linkedin");
  const [topic, setTopic] = useState(topicId ?? "");
  const [linksTo, setLinksTo] = useState<LinksTo | "">("");
  const [brief, setBrief] = useState("");
  const [target, setTarget] = useState("");
  const [signal, setSignal] = useState("");
  const [gate, setGate] = useState("");
  const [signals, setSignals] = useState<{ id: string; title: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  useEffect(() => {
    if (!open || signals) return;
    wg<SignalList>("signals").then((s) => setSignals(s.items.slice(0, 20).map((x) => ({ id: x.id, title: x.title })))).catch(() => setSignals([]));
  }, [open, signals]);

  const t = topics.find((x) => x.id === topic);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const p = await wg<HubPost>("posts/generate", {
        body: {
          platform, brief: brief.trim(), topic_id: topic || null, links_to: linksTo || null, target: target.trim() || null,
          source_kind: signal ? "signal" : "manual", source_ref_id: signal || null, gate_asset_id: gate || null,
          asset_type: platform === "web" ? "blog" : platform === "youtube" ? "video" : "post",
        },
      });
      setBrief("");
      setSignal("");
      onCreated(p);
    } catch (err) {
      setError(toNotice(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Write with AI"
      eyebrow="Content"
      width={560}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => submit()} loading={busy} disabled={!brief.trim() && !topic && !signal} icon={<Sparkles className="size-3.5" />}>
            Write the draft
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <p className="text-[13px] text-fg-2">
          Warmgraph first lists every claim it may make and its source: your approved claims, standard lines, the problem&apos;s links and the text you paste. The draft uses only those, follows your playbook, and lands as a draft for you to check.
        </p>
        <Field label="Platform" hint={WHAT_YOU_GET[platform]}>
          {(id) => (
            <Select id={id} value={platform} onChange={(e) => setPlatform(e.target.value)}>
              {POST_PLATFORMS.map((p) => <option key={p} value={p}>{p === "web" ? "Website (blog)" : platformLabel(p)}</option>)}
            </Select>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Field label="Problem or use case">
            {(id) => (
              <Select id={id} value={topic} onChange={(e) => setTopic(e.target.value)}>
                <option value="">None</option>
                {topics.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
              </Select>
            )}
          </Field>
          <Field label="Links to">
            {(id) => (
              <Select id={id} value={linksTo} onChange={(e) => setLinksTo(e.target.value as LinksTo | "")} disabled={!topic}>
                <option value="">{t ? "First live link" : "—"}</option>
                {(Object.keys(LINKS_TO_LABEL) as LinksTo[]).map((k) => (
                  <option key={k} value={k} disabled={!t?.[`${k}_url` as "blog_url"]}>{LINKS_TO_LABEL[k]}</option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        <Field label="Source text" hint="Paste the blog, README section, results or transcript lines the post is about. Each paragraph becomes a fact it may use.">
          {(id) => <Textarea id={id} rows={7} value={brief} onChange={(e) => setBrief(e.target.value)} placeholder="What should the post say, and to whom? Paste the source here." />}
        </Field>
        {(platform === "reddit" || platform === "stack_overflow" || platform === "devto" || platform === "hashnode") && (
          <Field label={platform === "reddit" ? "Subreddit" : platform === "stack_overflow" ? "Question link" : "Series"}>
            {(id) => <Input id={id} value={target} onChange={(e) => setTarget(e.target.value)} placeholder={platform === "reddit" ? "r/…" : platform === "stack_overflow" ? "https://stackoverflow.com/questions/…" : ""} />}
          </Field>
        )}
        <Field label="Build on a live conversation (optional)">
          {(id) => (
            <Select id={id} value={signal} onChange={(e) => setSignal(e.target.value)} disabled={!signals}>
              <option value="">{signals ? "None" : "Loading…"}</option>
              {(signals ?? []).map((s) => <option key={s.id} value={s.id}>{s.title.length > 80 ? `${s.title.slice(0, 80)}…` : s.title}</option>)}
            </Select>
          )}
        </Field>
        {!topic && assets.length > 0 && (
          <Field label="Wait for (optional)" hint="A page that must be live before the post goes out.">
            {(id) => (
              <Select id={id} value={gate} onChange={(e) => setGate(e.target.value)}>
                <option value="">Nothing</option>
                {assets.map((a) => <option key={a.id} value={a.id}>{a.title}</option>)}
              </Select>
            )}
          </Field>
        )}
        <ApiNotice error={error} />
      </form>
    </Drawer>
  );
}
