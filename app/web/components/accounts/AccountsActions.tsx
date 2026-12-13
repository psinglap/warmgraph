"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { Field, Input, Select, Textarea } from "@/components/ui/Form";
import { ApiNotice } from "@/components/ui/Notice";
import { useToast } from "@/components/ui/Toast";
import { toNotice, wg, type NoticeError } from "@/lib/client";

export function AccountsActions() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<NoticeError | null>(null);

  const sync = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      const r = await wg<{ new_messages: number }>("accounts/sync-gmail", { method: "POST" });
      toast(r.new_messages ? `${r.new_messages} new emails matched to accounts` : "Gmail is up to date");
      router.refresh();
    } catch (e) {
      setSyncError(toNotice(e));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button onClick={sync} loading={syncing} icon={<RefreshCw className="size-3.5" />}>
          Sync Gmail
        </Button>
        <Button variant="primary" onClick={() => setOpen(true)} icon={<Plus className="size-4" />}>
          Add account
        </Button>
      </div>
      <ApiNotice error={syncError} className="max-w-md" />
      <AddAccountDrawer open={open} onClose={() => setOpen(false)} />
    </div>
  );
}

function AddAccountDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [domain, setDomain] = useState("");
  const [country, setCountry] = useState("");
  const [priority, setPriority] = useState("");
  const [pitch, setPitch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<NoticeError | null>(null);

  const save = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await wg<{ id: string }>("accounts", {
        body: {
          name: name.trim(),
          domain: domain.trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "") || null,
          country: country.trim() || null,
          priority: priority ? Number(priority) : null,
          pitch: pitch.trim() || null,
        },
      });
      toast(`${name.trim()} added`);
      onClose();
      router.push(`/accounts/${r.id}`);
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
      title="Add account"
      eyebrow="Accounts"
      width={460}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => save()} loading={busy} disabled={!name.trim()}>
            Add account
          </Button>
        </>
      }
    >
      <form onSubmit={save} className="space-y-4">
        <Field label="Company name">{(id) => <Input id={id} autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Northwind" />}</Field>
        <Field label="Domain" hint="Used to match emails and signals to this account.">
          {(id) => <Input id={id} value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="northwind.com" />}
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Country">{(id) => <Input id={id} value={country} onChange={(e) => setCountry(e.target.value)} placeholder="US" />}</Field>
          <Field label="Priority">
            {(id) => (
              <Select id={id} value={priority} onChange={(e) => setPriority(e.target.value)}>
                <option value="">None</option>
                <option value="1">P1 · highest</option>
                <option value="2">P2</option>
                <option value="3">P3</option>
              </Select>
            )}
          </Field>
        </div>
        <Field label="Why them" hint="One line the composer can lean on.">
          {(id) => <Textarea id={id} rows={3} value={pitch} onChange={(e) => setPitch(e.target.value)} placeholder="What they run today and why now, e.g. a hiring post or a public issue." />}
        </Field>
        <ApiNotice error={error} />
        <button type="submit" className="hidden" />
      </form>
    </Drawer>
  );
}
