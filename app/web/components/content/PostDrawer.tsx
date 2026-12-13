"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, Link2, Lock, MessageSquare, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice, Notice } from "@/components/ui/Notice";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { fmtDate, fmtDateTime, timeAgo } from "@/lib/format";
import { platformLabel } from "@/lib/platforms";
import type { Asset } from "@/lib/types";
import type { HookOption, HubMeta, HubPost, LinksTo, PlaybookRule, PostType, PublishMethod } from "@/lib/types-content";
import {
  LINKS_TO_LABEL, METHOD_HINT, METHOD_LABEL, POST_PLATFORMS, POST_TYPE_LABEL, STATUS_FLOW, STATUS_FLOW_LABEL,
  fromLocalInput, gateLabel, rulesPlatformFor, toLocalInput, xLength,
} from "./util";

const ASSETS = [
  ["post", "Post"], ["blog", "Blog"], ["doc", "Doc"], ["code", "Code"], ["video", "Video"],
] as const;
const TARGET_HINT: Record<string, { label: string; placeholder: string }> = {
  reddit: { label: "Subreddit", placeholder: "r/dataengineering" },
  hacker_news: { label: "Type", placeholder: "Show HN, or a plain link" },
  stack_overflow: { label: "Question link", placeholder: "https://stackoverflow.com/questions/…" },
  web: { label: "Site path", placeholder: "/blog/…" },
  github: { label: "Repo", placeholder: "org/repo" },
  devto: { label: "Series or tags", placeholder: "series name" },
  hashnode: { label: "Series or tags", placeholder: "series name" },
  youtube: { label: "Playlist", placeholder: "Series playlist" },
};

type Form = {
  title: string; platform: string; asset_type: string; topic_id: string; links_to: string; why: string; post_type: string;
  body: string; image_alt: string; target: string; social_identity_id: string; publish_method: string; publish_at: string;
  due_date: string; series_id: string; gate_asset_id: string; canonical_url: string; post_link: string;
  owner_user_id: string; reviewer_user_id: string; notes: string;
};

function formOf(p: HubPost | null, init?: { platform?: string; asset_type?: string; topic_id?: string }): Form {
  return {
    title: p?.title ?? "", platform: p?.platform ?? init?.platform ?? "linkedin", asset_type: p?.asset_type ?? init?.asset_type ?? "post",
    topic_id: p?.topic_id ?? init?.topic_id ?? "", links_to: p?.links_to ?? (init?.topic_id ? "blog" : ""), why: p?.why ?? "",
    post_type: p?.post_type ?? "", body: p?.body ?? "", image_alt: p?.image_alt ?? "", target: p?.target ?? "",
    social_identity_id: p?.social_identity_id ?? "", publish_method: p?.publish_method ?? "", publish_at: toLocalInput(p?.publish_at ?? null),
    due_date: p?.due_date ?? "", series_id: p?.series_id ?? "", gate_asset_id: p?.gate_asset_id ?? "", canonical_url: p?.canonical_url ?? "",
    post_link: p?.post_link ?? "", owner_user_id: p?.owner_user_id ?? "", reviewer_user_id: p?.reviewer_user_id ?? "", notes: p?.notes ?? "",
  };
}

const NULLABLE = new Set<keyof Form>(["topic_id", "links_to", "post_type", "social_identity_id", "publish_method", "due_date", "series_id",
  "gate_asset_id", "owner_user_id", "reviewer_user_id", "target", "canonical_url", "post_link", "why", "image_alt", "notes"]);

function toBody(f: Form, only?: Form): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  (Object.keys(f) as (keyof Form)[]).forEach((k) => {
    if (only && f[k] === only[k]) return;
    if (k === "platform" && only) return;
    const v = f[k];
    if (k === "publish_at") out[k] = fromLocalInput(v);
    else if (k === "title") out[k] = v.trim() || `${platformLabel(f.platform)} post`;
    else out[k] = NULLABLE.has(k) ? v.trim() || null : v;
  });
  return out;
}

type Section = "content" | "publishing" | "review" | "stats" | "rules";

export function PostDrawer({ post: initialPost, initial, assets, onClose, onSaved }: {
  post: HubPost | null; initial?: { platform?: string; asset_type?: string; topic_id?: string }; assets: Asset[]; onClose: () => void; onSaved?: () => void;
}) {
  const toast = useToast();
  const [post, setPost] = useState<HubPost | null>(initialPost);
  const [form, setForm] = useState<Form>(() => formOf(initialPost, initial));
  const [saved, setSaved] = useState<Form>(() => formOf(initialPost, initial));
  const [section, setSection] = useState<Section>("content");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<NoticeError | null>(null);
  const [mode, setMode] = useState<null | "changes" | "publish" | "schedule">(null);
  const [comment, setComment] = useState("");
  const [liveUrl, setLiveUrl] = useState("");
  const [meta, setMeta] = useState<HubMeta | null>(null);
  const [rules, setRules] = useState<PlaybookRule[] | null>(null);
  const [check, setCheck] = useState<{ ok: boolean; status: number | null; reason: string | null } | null>(null);
  const [newSeries, setNewSeries] = useState("");
  const [stats, setStats] = useState<Record<string, string>>({});

  useEffect(() => {
    wg<HubMeta>("hub/meta").then(setMeta).catch(() => undefined);
    wg<PlaybookRule[]>("playbook").then(setRules).catch(() => setRules([]));
  }, []);

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);
  const set = (k: keyof Form) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const status = post?.status ?? "draft";
  const topic = meta?.topics.find((t) => t.id === form.topic_id) ?? null;
  const topicLink = topic && form.links_to ? (topic[`${form.links_to}_url` as "blog_url"] ?? null) : null;
  const topicLive = topic && form.links_to ? Boolean(topic[`${form.links_to}_live` as "blog_live"]) : true;
  const gateAsset = assets.find((a) => a.id === form.gate_asset_id);
  const gateBlocked = (gateAsset ? !gateAsset.is_live : false) || (topic && form.links_to ? !topicLive : false) || (!dirty && post ? !post.is_clear : false);
  const currentLink = form.topic_id ? topicLink : form.post_link || form.canonical_url || null;
  const formatRules = useMemo(
    () => (rules ?? []).filter((r) => r.active && r.section === "platform_format" && r.platform === rulesPlatformFor(form.platform)),
    [rules, form.platform],
  );

  const run = async (label: string, fn: () => Promise<HubPost>, msg: string) => {
    setBusy(label);
    setError(null);
    try {
      const p = await fn();
      setPost(p);
      const f = formOf(p);
      setForm(f);
      setSaved(f);
      setMode(null);
      toast(msg);
      onSaved?.();
      return p;
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const saveFirst = async (): Promise<HubPost> => {
    if (!post) return wg<HubPost>("posts", { body: { ...toBody(form), platform: form.platform, status: "draft" } });
    if (dirty) return wg<HubPost>(`posts/${post.id}`, { method: "PATCH", body: toBody(form, saved) });
    return post;
  };
  const save = () => run("save", saveFirst, post ? "Saved" : "Post created");
  const patchStatus = (s: string, extra: Record<string, unknown>, msg: string) =>
    run(s, async () => {
      const p = await saveFirst();
      return wg<HubPost>(`posts/${p.id}`, { method: "PATCH", body: { status: s, ...extra } });
    }, msg);
  const review = (decision: "approve" | "request_changes" | "comment", msg: string) =>
    run(decision, async () => {
      const p = await saveFirst();
      return wg<HubPost>(`posts/${p.id}/review`, { body: { decision, comment: comment.trim() || null } });
    }, msg);

  const checkLink = async () => {
    if (!post) return;
    setBusy("check");
    setError(null);
    try {
      if (dirty) await saveFirst();
      const r = await wg<{ check: { ok: boolean; status: number | null; reason: string | null }; post: HubPost }>(`posts/${post.id}/check-link`, { body: {} });
      setCheck(r.check);
      setPost(r.post);
    } catch (e) {
      setError(toNotice(e));
    } finally {
      setBusy(null);
    }
  };

  const addSeries = async () => {
    if (!newSeries.trim()) return;
    try {
      const s = await wg<{ id: string; name: string }>("series", { body: { name: newSeries.trim() } });
      setMeta((m) => (m ? { ...m, series: [...m.series.filter((x) => x.id !== s.id), s].sort((a, b) => a.name.localeCompare(b.name)) } : m));
      set("series_id")(s.id);
      setNewSeries("");
    } catch (e) {
      setError(toNotice(e));
    }
  };

  const saveStats = () =>
    run("stats", async () => {
      const p = await saveFirst();
      const body = Object.fromEntries(Object.entries(stats).filter(([, v]) => v !== "").map(([k, v]) => [k, Number(v)]));
      const r = await wg<HubPost>(`posts/${p.id}/stats`, { method: "PUT", body });
      setStats({});
      return r;
    }, "Stats saved");

  const remove = async () => {
    if (!post || !confirm("Delete this post? This can't be undone.")) return;
    setBusy("delete");
    try {
      await wg(`posts/${post.id}`, { method: "DELETE" });
      toast("Post deleted");
      onClose();
    } catch (e) {
      setError(toNotice(e));
      setBusy(null);
    }
  };

  const applyHook = (h: HookOption) => {
    if (h.kind === "title") set("title")(h.text);
    else if (h.kind === "hook") {
      const rest = form.body.split(/\n\s*\n/).slice(1).join("\n\n");
      set("body")(rest ? `${h.text}\n\n${rest}` : h.text);
    } else if (h.kind === "variant") set("body")(h.body);
  };

  // One primary action per state.
  let primary: React.ReactNode = null;
  const secondary: React.ReactNode[] = [];
  if (!post || status === "draft" || status === "idea" || status === "changes_needed") {
    primary = <Button variant="primary" onClick={() => patchStatus("in_review", {}, "Sent for review")} loading={busy === "in_review"}>Send for review</Button>;
    if (post) secondary.push(<Button key="ap" onClick={() => review("approve", "Approved. It's ready to go live.")} loading={busy === "approve"}>Approve</Button>);
  } else if (status === "in_review") {
    primary = <Button variant="primary" onClick={() => review("approve", "Approved. It's ready to go live.")} loading={busy === "approve"}>Approve</Button>;
    secondary.push(<Button key="rc" onClick={() => { setMode("changes"); setSection("review"); }}>Request changes</Button>);
  } else if (status === "ready" || status === "failed") {
    const method = (form.publish_method || post?.method || "manual") as PublishMethod;
    primary =
      method === "auto" ? (
        <Button variant="primary" onClick={() => setMode("schedule")} disabled={gateBlocked}>Schedule</Button>
      ) : (
        <Button variant="primary" onClick={() => setMode("publish")} disabled={gateBlocked}>Mark published</Button>
      );
    if (method === "auto") secondary.push(<Button key="mp" onClick={() => setMode("publish")} disabled={gateBlocked}>Mark published</Button>);
  } else if (status === "scheduled") {
    primary = <Button variant="primary" onClick={() => setMode("publish")} disabled={gateBlocked}>Mark published</Button>;
    secondary.push(<Button key="un" onClick={() => patchStatus("ready", {}, "Unscheduled")} loading={busy === "ready"}>Unschedule</Button>);
  }

  const platform = form.platform;
  const xPosts = platform === "x" ? form.body.split(/^\s*---\s*$/m).map((s) => s.trim()).filter(Boolean) : [];
  const liHook = platform === "linkedin" ? (form.body.trim().split(/\n\s*\n/)[0] ?? "") : "";
  const titleLimit = platform === "hacker_news" ? 80 : platform === "youtube" ? 60 : platform === "reddit" ? 300 : null;
  const identities = (meta?.identities ?? []).filter((i) => i.platform === platform || (platform === "hashnode" && i.platform === "devto"));
  const hooks = (post?.hooks ?? []) as HookOption[];
  const facts = post?.fact_sheet ?? [];
  const issues = post?.check?.issues ?? [];
  const m = post?.metrics;

  return (
    <Drawer
      open
      onClose={onClose}
      width={720}
      eyebrow={post ? `${platformLabel(post.platform)}${post.topic_title ? ` · ${post.topic_title}` : ""}` : "New post"}
      title={post?.title || "New post"}
      footer={
        <>
          {post && status !== "published" && (
            <Button variant="ghost" className="mr-auto text-crit" onClick={remove} loading={busy === "delete"} icon={<Trash2 className="size-3.5" />}>Delete</Button>
          )}
          {(dirty || !post) && <Button onClick={save} loading={busy === "save"}>{post ? "Save" : "Save draft"}</Button>}
          {secondary}
          {primary}
        </>
      }
    >
      <div className="space-y-4">
        {/* status flow */}
        {post && (
          <ol className="flex flex-wrap items-center gap-1 text-[11.5px]" aria-label="Status">
            {STATUS_FLOW.map((s, i) => {
              const idx = STATUS_FLOW.indexOf(status as (typeof STATUS_FLOW)[number]);
              const here = s === status;
              const past = idx > i && !(s === "changes_needed" && status !== "changes_needed");
              return (
                <li key={s} className="flex items-center gap-1">
                  {i > 0 && <span className="text-fg-3" aria-hidden>›</span>}
                  <span className={cn("rounded-full px-2 py-0.5", here ? "bg-main font-[650] text-on-main" : past ? "text-fg-2" : "text-fg-3")} aria-current={here ? "step" : undefined}>
                    {STATUS_FLOW_LABEL[s]}
                  </span>
                </li>
              );
            })}
            {status === "failed" && <Chip tone="crit">Failed</Chip>}
          </ol>
        )}

        {/* pinned: gate, post now, link, stats */}
        <div className="grid gap-2 rounded-[12px] border border-line bg-surface-2 p-3 text-[12.5px] sm:grid-cols-2">
          <div className="flex items-start gap-2">
            {gateBlocked ? <Lock className="mt-0.5 size-3.5 shrink-0 text-warn" aria-hidden /> : <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-ok" aria-hidden />}
            <div>
              <div className="font-[600] text-fg">{gateBlocked ? (post && !dirty ? gateLabel(post) : `Waiting on the ${gateAsset && !gateAsset.is_live ? gateAsset.title : (form.links_to || "link")}`) : "Clear to go live"}</div>
              <div className="text-fg-3">Holds the post until its blog, doc or code is live.</div>
            </div>
          </div>
          <div className="flex items-start gap-2">
            <Link2 className="mt-0.5 size-3.5 shrink-0 text-fg-3" aria-hidden />
            <div className="min-w-0 flex-1">
              {currentLink ? (
                <a href={currentLink} target="_blank" rel="noopener noreferrer" className="block truncate font-[600] text-fg hover:underline">{currentLink}</a>
              ) : (
                <div className="text-fg-3">No link yet{form.topic_id && form.links_to ? ` — add the ${form.links_to} link on its problem page` : ""}</div>
              )}
              <div className="flex flex-wrap items-center gap-2 text-fg-3">
                {form.topic_id && <span>Follows the problem page</span>}
                {post && currentLink && (
                  <button type="button" onClick={checkLink} className="font-[600] text-fg-2 hover:text-fg" disabled={busy === "check"}>
                    {busy === "check" ? "Checking…" : "Check link"}
                  </button>
                )}
                {(check || post?.link_checked_at) && (
                  <span className={(check?.ok ?? post?.link_ok) ? "text-ok" : "text-crit"}>
                    {(check?.ok ?? post?.link_ok) ? "Opens without signing in" : check?.reason ?? "Didn't open"}
                    {!check && post?.link_checked_at ? ` · ${timeAgo(post.link_checked_at)}` : ""}
                  </span>
                )}
              </div>
            </div>
          </div>
          {(post?.post_now_url || post?.live_url) && (
            <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
              {post?.post_now_url && status !== "published" && (
                <a href={post.post_now_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] bg-main px-2.5 text-[12.5px] font-[650] text-on-main hover:bg-main-hover">
                  <Send className="size-3.5" aria-hidden />
                  {platform === "hacker_news" ? "Post now on Hacker News" : platform === "stack_overflow" ? "Open the question" : "Post now"}
                </a>
              )}
              {post?.live_url && (
                <a href={post.live_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-[600] text-fg-2 hover:text-fg">
                  View live <ExternalLink className="size-3" aria-hidden />
                </a>
              )}
              {m && (
                <span className="num text-fg-3">
                  {Math.max(m.impressions, m.views).toLocaleString()} reach · {m.reactions} reactions · {m.comments} comments
                </span>
              )}
            </div>
          )}
        </div>

        {gateBlocked && (status === "ready" || status === "scheduled" || status === "failed") && (
          <Notice tone="warn">This post links to something that isn&apos;t live yet. It can go out once that link is live.</Notice>
        )}
        {issues.length > 0 && (
          <Notice tone="warn">
            <div className="font-[600]">Check before approving</div>
            <ul className="mt-1 list-disc pl-4">{issues.map((i) => <li key={i}>{i}</li>)}</ul>
          </Notice>
        )}

        {mode === "changes" && (
          <div className="space-y-2 rounded-[12px] border border-line bg-surface-2 p-3">
            <Field label="What should change?">{(id) => <Textarea id={id} rows={3} autoFocus value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Shorter hook, and drop the second claim." />}</Field>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
              <Button size="sm" variant="primary" onClick={() => review("request_changes", "Sent back for changes")} loading={busy === "request_changes"} disabled={!comment.trim()}>Request changes</Button>
            </div>
          </div>
        )}
        {mode === "schedule" && (
          <div className="space-y-2 rounded-[12px] border border-line bg-surface-2 p-3">
            <Field label="When should it go out?">{(id) => <Input id={id} type="datetime-local" autoFocus value={form.publish_at} onChange={(e) => set("publish_at")(e.target.value)} />}</Field>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
              <Button size="sm" variant="primary" disabled={!form.publish_at} loading={busy === "scheduled"} onClick={() => patchStatus("scheduled", { publish_at: fromLocalInput(form.publish_at) }, "Scheduled")}>Schedule</Button>
            </div>
          </div>
        )}
        {mode === "publish" && (
          <div className="space-y-2 rounded-[12px] border border-line bg-surface-2 p-3">
            <Field label="Link to the live post">{(id) => <Input id={id} type="url" autoFocus value={liveUrl} onChange={(e) => setLiveUrl(e.target.value)} placeholder="https://…" />}</Field>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setMode(null)}>Cancel</Button>
              <Button size="sm" variant="primary" disabled={!liveUrl.trim()} loading={busy === "published"} onClick={() => patchStatus("published", { live_url: liveUrl.trim() }, "Marked as published")}>Mark published</Button>
            </div>
          </div>
        )}
        <ApiNotice error={error} />

        <Tabs
          size="sm"
          value={section}
          onChange={(k) => setSection(k as Section)}
          items={[
            { key: "content", label: "Content" },
            { key: "publishing", label: "Publishing" },
            { key: "review", label: "Review", count: post?.reviews.length || undefined },
            { key: "stats", label: "Stats" },
            { key: "rules", label: "Rules & facts", count: facts.length || undefined },
          ]}
        />

        {section === "content" && (
          <div className="space-y-4">
            <Field label="Title" hint={titleLimit ? undefined : "For you and the board. On Hacker News, Reddit, dev.to and YouTube it's the post title."}>
              {(id) => (
                <div>
                  <Input id={id} value={form.title} onChange={(e) => set("title")(e.target.value)} placeholder="What's this post about?" />
                  {titleLimit && (
                    <p className={cn("mt-1 text-[12px] num", form.title.length > titleLimit ? "text-crit" : "text-fg-3")}>
                      {form.title.length}/{titleLimit}
                    </p>
                  )}
                </div>
              )}
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Platform">
                {(id) => (
                  <Select id={id} value={form.platform} onChange={(e) => set("platform")(e.target.value)} disabled={Boolean(post)}>
                    {POST_PLATFORMS.map((p) => <option key={p} value={p}>{p === "web" ? "Website (blog, docs)" : platformLabel(p)}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Asset">
                {(id) => (
                  <Select id={id} value={form.asset_type} onChange={(e) => set("asset_type")(e.target.value)}>
                    {ASSETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Post type">
                {(id) => (
                  <Select id={id} value={form.post_type} onChange={(e) => set("post_type")(e.target.value)}>
                    <option value="">Not set</option>
                    {(Object.keys(POST_TYPE_LABEL) as PostType[]).map((k) => <option key={k} value={k}>{POST_TYPE_LABEL[k]}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-[1fr_160px]">
              <Field label="Problem or use case">
                {(id) => (
                  <Select id={id} value={form.topic_id} onChange={(e) => setForm((f) => ({ ...f, topic_id: e.target.value, links_to: e.target.value && !f.links_to ? "blog" : f.links_to }))}>
                    <option value="">None</option>
                    {(meta?.topics ?? []).map((t) => <option key={t.id} value={t.id}>{t.kind === "problem" ? "Problem: " : "Use case: "}{t.title}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Links to">
                {(id) => (
                  <Select id={id} value={form.links_to} onChange={(e) => set("links_to")(e.target.value)} disabled={!form.topic_id}>
                    <option value="">Nothing</option>
                    {(Object.keys(LINKS_TO_LABEL) as LinksTo[]).map((k) => <option key={k} value={k}>{LINKS_TO_LABEL[k]}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            {!form.topic_id && (
              <Field label="Link in the post" hint="Pick a problem or use case above and this follows its link automatically.">
                {(id) => <Input id={id} type="url" value={form.post_link} onChange={(e) => set("post_link")(e.target.value)} placeholder="https://…" />}
              </Field>
            )}
            <Field label="Why" hint="The problem or use case it answers, and why on this platform.">
              {(id) => <Textarea id={id} rows={2} value={form.why} onChange={(e) => set("why")(e.target.value)} />}
            </Field>

            {hooks.filter((h) => h.kind === "hook" || h.kind === "title").length > 0 && (
              <section>
                <div className="eyebrow mb-1.5">{hooks.some((h) => h.kind === "title") ? "Title options" : "Hook options"}</div>
                <ul className="space-y-1.5">
                  {hooks.map((h, i) =>
                    h.kind === "hook" || h.kind === "title" ? (
                      <li key={i} className="flex items-start gap-2 rounded-[10px] border border-line p-2.5 text-[12.5px]">
                        <div className="min-w-0 flex-1">
                          <p className="text-fg">{h.text}</p>
                          <p className="mt-0.5 text-fg-3">
                            {h.chars} characters{h.recommended ? " · recommended" : ""}
                            {h.why ? ` · ${h.why}` : ""}
                          </p>
                        </div>
                        <Button size="sm" variant="ghost" onClick={() => applyHook(h)}>Use</Button>
                      </li>
                    ) : null,
                  )}
                </ul>
              </section>
            )}

            <Field label={platform === "stack_overflow" ? "Research brief (you write the answer yourself)" : platform === "hacker_news" ? "First comment" : "Post"}>
              {(id) => (
                <div>
                  <Textarea id={id} rows={14} value={form.body} onChange={(e) => set("body")(e.target.value)} placeholder="Exactly what gets published." />
                  {platform === "x" && (
                    <div className="mt-1 flex flex-wrap gap-2 text-[12px] num">
                      {(xPosts.length ? xPosts : [""]).map((p, i) => {
                        const n = xLength(p);
                        return <span key={i} className={n > 280 ? "text-crit" : "text-fg-3"}>{xPosts.length > 1 ? `${i + 1}/ ` : ""}{n}/280</span>;
                      })}
                      <span className="text-fg-3">· links count as 23 · separate thread posts with a line of ---</span>
                    </div>
                  )}
                  {platform === "linkedin" && form.body.length > 0 && (
                    <>
                      <p className={cn("mt-1 text-[12px] num", liHook.length > 210 || form.body.length > 3000 ? "text-crit" : "text-fg-3")}>
                        Hook {liHook.length}/210 · total {form.body.length.toLocaleString()} (best 1,300–2,000, at most 3,000)
                      </p>
                      <div className="mt-2 rounded-[10px] border border-line bg-surface-2 p-3">
                        <div className="eyebrow mb-1">What shows before &ldquo;…see more&rdquo;</div>
                        <p className="whitespace-pre-wrap text-[12.5px] text-fg">
                          {form.body.slice(0, 210)}
                          {form.body.length > 210 && <span className="text-fg-3">…see more</span>}
                        </p>
                      </div>
                    </>
                  )}
                  {platform === "stack_overflow" && <p className="mt-1 text-[12px] text-fg-3">Stack Overflow doesn&apos;t allow AI-written answers. Use this to write, test and post your own.</p>}
                </div>
              )}
            </Field>

            {hooks.filter((h) => h.kind === "variant").map((h, i) =>
              h.kind === "variant" ? (
                <section key={i} className="rounded-[12px] border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="eyebrow">{h.label}</div>
                    <Button size="sm" variant="ghost" onClick={() => applyHook(h)}>Use this version</Button>
                  </div>
                  {h.first_comment && (
                    <div className="mt-2">
                      <div className="mb-1 flex items-center justify-between text-[12px] text-fg-3">
                        <span>First comment</span>
                        <button type="button" className="inline-flex items-center gap-1 font-[600] text-fg-2 hover:text-fg" onClick={() => navigator.clipboard.writeText(h.first_comment).then(() => toast("Copied"))}>
                          <Copy className="size-3" aria-hidden /> Copy
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap rounded-[10px] bg-surface-2 p-2.5 text-[12.5px] text-fg">{h.first_comment}</p>
                    </div>
                  )}
                </section>
              ) : null,
            )}

            {(form.post_type === "image" || form.post_type === "carousel" || platform === "linkedin" || platform === "x") && (
              <Field label="Image alt text" hint="Describes the image for people using screen readers.">
                {(id) => <Input id={id} value={form.image_alt} onChange={(e) => set("image_alt")(e.target.value)} />}
              </Field>
            )}
          </div>
        )}

        {section === "publishing" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={TARGET_HINT[platform]?.label ?? "Where"} hint={platform === "stack_overflow" ? "“Post now” opens this question." : undefined}>
                {(id) => <Input id={id} value={form.target} onChange={(e) => set("target")(e.target.value)} placeholder={TARGET_HINT[platform]?.placeholder ?? "Company page"} />}
              </Field>
              <Field label="Social account">
                {(id) => (
                  <Select id={id} value={form.social_identity_id} onChange={(e) => set("social_identity_id")(e.target.value)}>
                    <option value="">{identities.length ? "Choose an account" : "No accounts for this platform"}</option>
                    {identities.map((i) => <option key={i.id} value={i.id}>{i.display_name || i.handle}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="How it goes out" hint={form.publish_method ? METHOD_HINT[form.publish_method as PublishMethod] : "Uses the channel's setting."}>
                {(id) => (
                  <Select id={id} value={form.publish_method} onChange={(e) => set("publish_method")(e.target.value)}>
                    <option value="">Channel setting{post?.method ? ` (${METHOD_LABEL[post.method]})` : ""}</option>
                    {(Object.keys(METHOD_LABEL) as PublishMethod[]).map((k) => <option key={k} value={k}>{METHOD_LABEL[k]}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Publish time">{(id) => <Input id={id} type="datetime-local" value={form.publish_at} onChange={(e) => set("publish_at")(e.target.value)} />}</Field>
              <Field label="Due date" hint="When it should be ready. Not the publish time.">{(id) => <Input id={id} type="date" value={form.due_date} onChange={(e) => set("due_date")(e.target.value)} />}</Field>
              <Field label="Series">
                {(id) => (
                  <div className="flex gap-2">
                    <Select id={id} value={form.series_id} onChange={(e) => set("series_id")(e.target.value)} className="flex-1">
                      <option value="">None</option>
                      {(meta?.series ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </Select>
                  </div>
                )}
              </Field>
            </div>
            <div className="flex gap-2">
              <Input aria-label="New series name" value={newSeries} onChange={(e) => setNewSeries(e.target.value)} placeholder="New series, e.g. Developer pain" className="max-w-xs" />
              <Button size="sm" onClick={addSeries} disabled={!newSeries.trim()}>Add series</Button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Also wait for" hint="Another page that must be live first.">
                {(id) => (
                  <Select id={id} value={form.gate_asset_id} onChange={(e) => set("gate_asset_id")(e.target.value)}>
                    <option value="">Nothing else</option>
                    {assets.map((a) => <option key={a.id} value={a.id}>{a.is_live ? "● " : "○ "}{a.title}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Canonical link" hint="For cross-posts: the original on your blog.">
                {(id) => <Input id={id} type="url" value={form.canonical_url} onChange={(e) => set("canonical_url")(e.target.value)} placeholder="https://…" />}
              </Field>
            </div>
            {post?.live_url && (
              <p className="text-[12.5px] text-fg-2">
                Live since {fmtDate(post.published_at)} ·{" "}
                <a href={post.live_url} target="_blank" rel="noopener noreferrer" className="font-[600] text-fg hover:underline">{post.live_url}</a>
              </p>
            )}
          </div>
        )}

        {section === "review" && (
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Owner">
                {(id) => (
                  <Select id={id} value={form.owner_user_id} onChange={(e) => set("owner_user_id")(e.target.value)}>
                    <option value="">Nobody</option>
                    {(meta?.members ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </Select>
                )}
              </Field>
              <Field label="Reviewer">
                {(id) => (
                  <Select id={id} value={form.reviewer_user_id} onChange={(e) => set("reviewer_user_id")(e.target.value)}>
                    <option value="">Nobody</option>
                    {(meta?.members ?? []).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </Select>
                )}
              </Field>
            </div>
            <Field label="Review notes" hint="For the team only. Never published.">
              {(id) => <Textarea id={id} rows={3} value={form.notes} onChange={(e) => set("notes")(e.target.value)} />}
            </Field>
            {post?.approved_at && <p className="text-[12.5px] text-ok">Approved {fmtDateTime(post.approved_at)}</p>}
            {post && (
              <section>
                <div className="eyebrow mb-2">Review history</div>
                {post.reviews.length === 0 ? (
                  <p className="text-[12.5px] text-fg-3">No reviews yet.</p>
                ) : (
                  <ol className="space-y-2">
                    {post.reviews.map((r, i) => (
                      <li key={i} className="flex items-start gap-2 text-[12.5px]">
                        <MessageSquare className="mt-0.5 size-3.5 shrink-0 text-fg-3" aria-hidden />
                        <div>
                          <span className="font-[600] text-fg">{r.decision === "approve" ? "Approved" : r.decision === "request_changes" ? "Changes requested" : "Comment"}</span>
                          <span className="text-fg-3"> · {timeAgo(r.at)}</span>
                          {r.comment && <p className="text-fg-2">{r.comment}</p>}
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}
          </div>
        )}

        {section === "stats" && (
          <div className="space-y-4">
            {m ? (
              <dl className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {([["Impressions", m.impressions], ["Views", m.views], ["Reactions", m.reactions], ["Comments", m.comments], ["Shares", m.shares], ["Clicks", m.clicks]] as [string, number][]).map(([k, v]) => (
                  <div key={k} className="rounded-[10px] bg-surface-2 px-2 py-1.5 text-center">
                    <dd className="num text-[15px] font-[650] text-fg">{(v ?? 0).toLocaleString()}</dd>
                    <dt className="text-[11px] text-fg-3">{k}</dt>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-[12.5px] text-fg-3">No stats yet. Reddit, Hacker News, Stack Overflow, dev.to and public YouTube videos update every morning.</p>
            )}
            {m?.date && <p className="text-[12px] text-fg-3">As of {fmtDate(m.date)}</p>}
            {post && (
              <section className="rounded-[12px] border border-line p-3">
                <div className="eyebrow mb-1">Add today&apos;s numbers</div>
                <p className="mb-2 text-[12px] text-fg-3">LinkedIn and X numbers can&apos;t be read for free; copy them from the post&apos;s analytics.</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {["impressions", "views", "reactions", "comments", "shares", "clicks"].map((k) => (
                    <Field key={k} label={k[0].toUpperCase() + k.slice(1)}>
                      {(id) => <Input id={id} type="number" min={0} inputMode="numeric" value={stats[k] ?? ""} onChange={(e) => setStats((s) => ({ ...s, [k]: e.target.value }))} />}
                    </Field>
                  ))}
                </div>
                <div className="mt-2 flex justify-end">
                  <Button size="sm" onClick={saveStats} loading={busy === "stats"} disabled={!Object.values(stats).some((v) => v !== "")}>Save numbers</Button>
                </div>
              </section>
            )}
          </div>
        )}

        {section === "rules" && (
          <div className="space-y-5">
            <section>
              <div className="eyebrow mb-1.5">Format rules for {platformLabel(platform)}</div>
              {rules === null ? (
                <p className="text-[12.5px] text-fg-3">Loading…</p>
              ) : formatRules.length ? (
                <ul className="list-disc space-y-1 pl-5 text-[12.5px] text-fg-2">{formatRules.map((r) => <li key={r.id}>{r.rule}</li>)}</ul>
              ) : (
                <p className="text-[12.5px] text-fg-3">No rules for this platform yet.</p>
              )}
            </section>
            <section>
              <div className="eyebrow mb-1.5">Fact sheet</div>
              {facts.length === 0 ? (
                <p className="text-[12.5px] text-fg-3">Posts written with AI list every claim they may make and where it comes from. Every line in the post maps to one.</p>
              ) : (
                <div className="overflow-x-auto rounded-[12px] border border-line">
                  <table className="w-full text-left text-[12.5px]">
                    <thead className="bg-surface-2 text-fg-3">
                      <tr><th className="px-3 py-2 font-[600]">Claim we may make</th><th className="px-3 py-2 font-[600]">Source</th><th className="px-3 py-2 font-[600]">Used</th></tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {facts.map((f, i) => (
                        <tr key={f.id ?? i} className={f.used === false ? "text-fg-3" : "text-fg"}>
                          <td className="px-3 py-2 align-top">{f.claim}</td>
                          <td className="px-3 py-2 align-top break-all">
                            {/^https?:\/\//.test(f.source) ? <a href={f.source} target="_blank" rel="noopener noreferrer" className="hover:underline">{f.source}</a> : f.source}
                          </td>
                          <td className="px-3 py-2 align-top">{f.used ? "Yes" : "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </Drawer>
  );
}
