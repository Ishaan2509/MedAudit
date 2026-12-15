"use client";

import { useId, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowLeftRight } from "lucide-react";
import { ROLE_LABELS, homeFor, useSession, type Role } from "@/lib/session";
import { API_MODE, switchRole } from "@/lib/remote";

// True from the moment a switch starts until the new area has opened, so the page being left shows "Switching…"
// rather than briefly telling the person they are in the wrong place.
let switching = false;
const watchers = new Set<() => void>();
export function setSwitching(value: boolean) { if (switching !== value) { switching = value; watchers.forEach((watch) => watch()); } }
export function useSwitching() {
  return useSyncExternalStore((watch) => { watchers.add(watch); return () => { watchers.delete(watch); }; }, () => switching, () => false);
}

/**
 * The switch itself. Lets a person who holds more than one role on their account move between them without signing out. It renders
 * nothing for everyone else. The server decides which roles are allowed; this only asks.
 */
export function useRoleSwitch() {
  const session = useSession();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const roles: Role[] = API_MODE ? session?.roles ?? [] : [];
  /** `to` is where to land afterwards; by default the new role's home. */
  const change = async (role: Role, to?: string) => {
    if (!session || role === session.role || busy) return;
    setBusy(true);
    setSwitching(true);
    const result = await switchRole(role);
    setBusy(false);
    if (result.ok) {
      toast.success(`Now acting as ${ROLE_LABELS[result.role]}`);
      router.push(to ?? homeFor(result.role));
      // Never leave the page stuck if the destination does not clear it.
      window.setTimeout(() => setSwitching(false), 8000);
    } else { setSwitching(false); toast.error(result.message); }
  };
  return { session, roles, busy, change };
}

export function RoleSwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { session, roles, busy, change } = useRoleSwitch();
  const id = useId();
  if (!session || roles.length < 2) return null;
  if (collapsed) {
    const next = roles[(roles.indexOf(session.role) + 1) % roles.length];
    return (
      <button type="button" disabled={busy} onClick={() => void change(next)} title={`Switch to ${ROLE_LABELS[next]}`} aria-label={`Acting as ${ROLE_LABELS[session.role]}. Switch to ${ROLE_LABELS[next]}`}
        className="mb-3 grid h-10 w-full place-items-center rounded-xl border border-[#dce7e1] bg-white text-[#1e7a5f] disabled:opacity-60"><ArrowLeftRight size={16} aria-hidden="true" /></button>
    );
  }
  return (
    <div className="mb-3">
      <label htmlFor={id} className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[#52635d]"><ArrowLeftRight size={12} aria-hidden="true" />Acting as</label>
      <select id={id} value={session.role} disabled={busy} onChange={(event) => void change(event.target.value as Role)}
        className="h-10 w-full rounded-xl border border-[#dce7e1] bg-white px-3 text-sm font-semibold text-[#26352f] disabled:opacity-60">
        {roles.map((role) => <option key={role} value={role}>{ROLE_LABELS[role]}</option>)}
      </select>
    </div>
  );
}
