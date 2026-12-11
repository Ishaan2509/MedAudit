"use client";
// Admin / case manager: choose who reviews a case. Analysts then see only their cases plus the unassigned queue.
import { useEffect, useState } from "react";
import { act } from "@/lib/actions";
import { API_MODE, listAccounts } from "@/lib/remote";
import { DEMO_REVIEWER, DEMO_STAFF, useSession } from "@/lib/session";
import { STAFF_ROLE_LABELS, type StaffRole } from "@/lib/engine/prd-types";
import type { AuditCase } from "@/lib/engine/store-core";
import { show } from "./ui";

export function AssignCase({ item }: { item: AuditCase }) {
  const session = useSession();
  const [staff, setStaff] = useState<Array<{ id: string; name: string; role?: string }>>(() => API_MODE ? [] : [DEMO_STAFF, DEMO_REVIEWER].map((s) => ({ id: s.userId, name: s.name, role: "analyst" })));
  const canAssign = !session?.staffRole || session.staffRole === "admin" || session.staffRole === "case manager";
  useEffect(() => {
    if (!API_MODE || !canAssign) return;
    void listAccounts().then((list) => setStaff((list ?? []).filter((a) => a.role === "staff").map((a) => ({ id: a.id, name: a.name, role: a.staffRole }))));
  }, [canAssign]);
  const assigned = item.assignedStaffIds ?? [];
  if (!canAssign) return <p className="text-xs text-[#718079]">Assigned to: {item.analyst ?? "unassigned"}</p>;
  return <label className="flex flex-wrap items-center gap-2 text-xs text-[#52635d]">Reviewer
    <select aria-label="Assign reviewer" value={assigned[0] ?? ""} onChange={async (e) => {
      const chosen = staff.find((s) => s.id === e.target.value);
      show(await act.assignCase({ caseId: item.id, staff: chosen ? [{ id: chosen.id, name: chosen.name }] : [], actor: session?.name ?? "Staff" }));
    }} className="h-8 rounded-lg border border-[#dce7e1] bg-white px-2">
      <option value="">Unassigned (shared queue)</option>
      {staff.map((s) => <option key={s.id} value={s.id}>{s.name}{s.role ? ` · ${STAFF_ROLE_LABELS[s.role as StaffRole] ?? s.role}` : ""}</option>)}
    </select>
  </label>;
}
