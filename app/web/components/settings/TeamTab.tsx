import { Chip } from "@/components/ui/Chip";
import { initials } from "@/lib/format";
import type { Settings } from "@/lib/types";
import { Panel } from "./shared";

export function TeamTab({ members }: { members: Settings["members"] }) {
  return (
    <Panel title="Team" hint="Everyone with access to this workspace. Owners and admins can change settings.">
      <ul className="divide-y divide-line">
        {members.map((m) => (
          <li key={m.email} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            <span className="flex size-8 items-center justify-center rounded-full bg-surface-3 text-[11.5px] font-[700] text-fg-2">{initials(m.name ?? m.email)}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13.5px] font-[600]">{m.name ?? m.email.split("@")[0]}</span>
              <span className="block truncate text-[12px] text-fg-3">{m.email}</span>
            </span>
            <Chip tone={m.role === "owner" ? "lift" : "neutral"}>{m.role.replace(/^\w/, (c) => c.toUpperCase())}</Chip>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-[12.5px] text-fg-3">Inviting teammates is coming soon. For now, teammates join when an owner adds them on the server.</p>
    </Panel>
  );
}
