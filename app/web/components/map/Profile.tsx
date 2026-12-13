"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { Toggle } from "@/components/ui/Toggle";
import { ApiNotice } from "@/components/ui/Notice";
import { toNotice, wg, type NoticeError } from "@/lib/client";
import { fmtDate } from "@/lib/format";
import type { Claim, MapData } from "@/lib/types-map";
import { ExtLink, Info, Section } from "./Section";
import { FACT, label } from "./util";

const URL_TAIL = /\s*[[(]?(https?:\/\/[^\s\])]+)[\])]?\s*$/;

/** "Fast writes [https://…]" → text + source link. */
function splitSource(s: string): [string, string | null] {
  const m = s.match(URL_TAIL);
  return m ? [s.slice(0, m.index).trim(), m[1]] : [s, null];
}

export function ProfileSection({ map }: { map: MapData }) {
  const p = map.profile;
  const product = p?.product_name || p?.company_name || "The product";
  if (!p?.one_liner && !p?.category) {
    return (
      <Section id="profile" eyebrow="Profile" title="Your profile appears here after the first Live run">
        <p className="text-[13px] text-fg-2">
          Start a{" "}
          <a href="/run" className="font-[600] text-fg underline decoration-line-strong underline-offset-2 hover:decoration-fg">
            Live run
          </a>
          : its first agent reads your site and writes the profile every other page uses.
        </p>
      </Section>
    );
  }
  return (
    <Section id="profile" eyebrow="Profile" title={<>{product}{p?.category ? <span className="text-fg-2"> · {p.category}</span> : null}</>} sub={p?.one_liner}>
      <div className="space-y-6">
        <div className="flex flex-wrap gap-1.5">
          {p?.product_type && <Chip tone="lift">{label(p.product_type)}</Chip>}
          {p?.open_source_relation && <Chip>{p.open_source_relation}</Chip>}
          {(p?.regions ?? []).map((r) => (
            <Chip key={r} tone="outline">
              {r}
            </Chip>
          ))}
        </div>

        {!!(p?.strong_today?.length || p?.missing?.length) && (
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="eyebrow mb-2">What it does well today</div>
            <ul className="space-y-1.5 text-[13px]">
              {(p?.strong_today ?? []).map((s, i) => {
                const [text, url] = splitSource(s);
                return (
                  <li key={i} className="flex gap-2">
                    <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-ok" aria-hidden />
                    <span>
                      {text}
                      <Info url={url} />
                    </span>
                  </li>
                );
              })}
              {!p?.strong_today?.length && <li className="text-fg-3">Not found yet.</li>}
            </ul>
          </div>
          <div>
            <div className="eyebrow mb-2">Not yet</div>
            <ul className="space-y-1.5 text-[13px] text-fg-2">
              {(p?.missing ?? []).map((s, i) => (
                <li key={i} className="flex gap-2">
                  <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-fg-3" aria-hidden />
                  {s}
                </li>
              ))}
              {!p?.missing?.length && <li className="text-fg-3">Nothing listed.</li>}
            </ul>
          </div>
        </div>
        )}

        {map.standard_lines.length > 0 && (
        <div>
          <div className="eyebrow mb-2">Standard lines</div>
          {map.standard_lines.length ? (
            <dl className="divide-y divide-line rounded-[12px] border border-line">
              {map.standard_lines.map((l) => (
                <div key={l.topic} className="grid gap-1 px-3.5 py-2.5 sm:grid-cols-[140px_1fr] sm:gap-3">
                  <dt className="text-[12.5px] font-[600] text-fg-2">{l.topic}</dt>
                  <dd className="text-[13px] text-fg">{l.text}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
        )}

        {!!(p?.voice || p?.own_repos?.length || p?.own_benchmarks?.length) && (
          <dl className="grid gap-3 text-[13px] sm:grid-cols-3">
            {p?.voice && (
              <div>
                <dt className="eyebrow mb-1">Voice</dt>
                <dd className="text-fg-2">{p.voice}</dd>
              </div>
            )}
            {!!p?.own_repos?.length && (
              <div>
                <dt className="eyebrow mb-1">Own repos</dt>
                <dd className="flex flex-col gap-0.5">
                  {p.own_repos.map((r) => (
                    <ExtLink key={r} href={`https://github.com/${r}`} icon>
                      {r}
                    </ExtLink>
                  ))}
                </dd>
              </div>
            )}
            {!!p?.own_benchmarks?.length && (
              <div>
                <dt className="eyebrow mb-1">Own benchmarks</dt>
                <dd className="flex flex-col gap-0.5">
                  {p.own_benchmarks.map((r) => (
                    <ExtLink key={r} href={r} icon className="truncate">
                      {r.replace(/^https?:\/\/(www\.)?/, "")}
                    </ExtLink>
                  ))}
                </dd>
              </div>
            )}
          </dl>
        )}

        <ClaimsRegister claims={map.claims} />
      </div>
    </Section>
  );
}

function ClaimsRegister({ claims }: { claims: Claim[] }) {
  const router = useRouter();
  const [error, setError] = useState<NoticeError | null>(null);
  const [adding, setAdding] = useState(false);
  const approved = claims.filter((c) => c.approved).length;

  const call = async (path: string, init: { method?: string; body?: unknown }) => {
    setError(null);
    try {
      await wg(path, init);
      router.refresh();
      return true;
    } catch (e) {
      setError(toNotice(e));
      return false;
    }
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="eyebrow">
          Claims register <span className="num normal-case text-fg-3">· {approved} of {claims.length} approved</span>
        </div>
        <Button size="sm" variant="ghost" icon={<Plus className="size-3.5" />} onClick={() => setAdding(true)}>
          Add claim
        </Button>
      </div>
      <ul className="divide-y divide-line rounded-[12px] border border-line">
        {adding && (
          <li className="px-3.5 py-3">
            <ClaimForm
              onCancel={() => setAdding(false)}
              onSave={async (v) => {
                if (await call("map/claims", { body: v })) setAdding(false);
              }}
            />
          </li>
        )}
        {claims.map((c) => (
          <ClaimRow key={c.id} claim={c} call={call} />
        ))}
        {!claims.length && !adding && <li className="px-3.5 py-3 text-[13px] text-fg-3">No claims yet. Posts only use approved claims.</li>}
      </ul>
      <ApiNotice error={error} className="mt-2" />
    </div>
  );
}

function ClaimRow({ claim: c, call }: { claim: Claim; call: (path: string, init: { method?: string; body?: unknown }) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  if (editing) {
    return (
      <li className="px-3.5 py-3">
        <ClaimForm
          initial={c}
          onCancel={() => setEditing(false)}
          onSave={async (v) => {
            if (await call(`map/claims/${c.id}`, { method: "PATCH", body: v })) setEditing(false);
          }}
        />
      </li>
    );
  }
  return (
    <li className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-3.5 py-2.5 text-[13px]">
      <Toggle
        checked={c.approved}
        disabled={busy}
        label={c.approved ? "Approved: posts may use it" : "Approve for posts"}
        onChange={async (v) => {
          setBusy(true);
          await call(`map/claims/${c.id}`, { method: "PATCH", body: { approved: v } });
          setBusy(false);
        }}
      />
      <div className="min-w-0 flex-1">
        <span>
          {c.number && <span className="num font-[650]">{c.number} </span>}
          {c.text}
        </span>
        <Info url={c.url} label={c.label ? FACT[c.label] : null} date={c.published_on ? fmtDate(c.published_on, { month: "short", year: "numeric" }) : null} />
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          {c.label && <Chip tone={c.label === "UNVERIFIED" ? "warn" : c.label === "V" || c.label === "INDEP" ? "ok" : "outline"}>{FACT[c.label]}</Chip>}
          {!c.url && <Chip tone="warn">No source</Chip>}
          {c.approved && c.approved_at && (
            <span className="text-[11.5px] text-fg-3">
              Approved{c.approved_by ? ` by ${c.approved_by}` : ""} · {fmtDate(c.approved_at)}
            </span>
          )}
        </div>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" onClick={() => setEditing(true)} aria-label="Edit claim" className="rounded-md p-1.5 text-fg-3 hover:bg-surface-2 hover:text-fg">
          <Pencil className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label="Delete claim"
          onClick={() => {
            if (window.confirm("Delete this claim? Posts will stop using it.")) void call(`map/claims/${c.id}`, { method: "DELETE" });
          }}
          className="rounded-md p-1.5 text-fg-3 hover:bg-surface-2 hover:text-crit"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </li>
  );
}

function ClaimForm({ initial, onSave, onCancel }: { initial?: Claim; onSave: (v: { text: string; number: string | null; source_url?: string }) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(initial?.text ?? "");
  const [number, setNumber] = useState(initial?.number ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [busy, setBusy] = useState(false);
  const field = "h-8 rounded-[8px] border border-line-strong bg-surface px-2.5 text-[13px] text-fg outline-none focus:border-fg-3";
  return (
    <form
      className="grid gap-2 sm:grid-cols-[110px_1fr]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        await onSave({ text, number: number || null, ...(url !== (initial?.url ?? "") ? { source_url: url } : {}) });
        setBusy(false);
      }}
    >
      <input aria-label="Number" placeholder="Number" value={number} onChange={(e) => setNumber(e.target.value)} className={field} />
      <input aria-label="Claim" placeholder="What the company says" value={text} onChange={(e) => setText(e.target.value)} className={field} required />
      <input aria-label="Source link" placeholder="https://source" value={url} onChange={(e) => setUrl(e.target.value)} className={`${field} sm:col-span-2`} />
      <div className="flex gap-2 sm:col-span-2">
        <Button size="sm" variant="primary" type="submit" loading={busy} icon={<Check className="size-3.5" />}>
          Save
        </Button>
        <Button size="sm" variant="ghost" onClick={onCancel} icon={<X className="size-3.5" />}>
          Cancel
        </Button>
      </div>
      {initial?.approved && <p className="text-[11.5px] text-fg-3 sm:col-span-2">Saving a change sends the claim back for approval.</p>}
    </form>
  );
}
