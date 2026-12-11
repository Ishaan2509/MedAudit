// Operations governance (PRD §5.2, §2.2, §10.4): case assignment, the state legal-routes matrix, scheme registry
// verification and the service-status notice. Framework-free; shared by the browser demo and the Express API.
import { getSnapshot, mutateStore, now, type ActionResult } from "./store-core.ts";
import type { StateLegalRoute } from "./prd-types.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
function log(draft: ReturnType<typeof getSnapshot>, title: string, detail: string, actor: string) {
  draft.auditLogs.unshift({ id: id("LOG"), title, detail, actor, timestamp: now(), type: "manager" });
}

/** Admin / case manager: assigns reviewers. Analysts and insurance specialists then see only their cases and unassigned ones. */
export function assignCase(input: { caseId: string; staff: Array<{ id: string; name: string }>; actor: string }): ActionResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  const staff = (input.staff ?? []).filter((s) => s && typeof s.id === "string" && typeof s.name === "string" && s.id && s.name).slice(0, 5);
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.assignedStaffIds = staff.map((s) => s.id);
    if (staff[0]) target.analyst = staff[0].name;
    target.events.unshift({ id: id("EV"), title: staff.length ? "Reviewer assigned" : "Assignment cleared", detail: staff.map((s) => s.name).join(", ") || "Back in the shared queue", actor: input.actor, timestamp: now(), type: "analyst" });
    log(draft, "Case assignment changed", `${item.id}: ${staff.map((s) => s.name).join(", ") || "unassigned"}`, input.actor);
  });
  return { ok: true, message: staff.length ? `Assigned to ${staff.map((s) => s.name).join(", ")}` : "Assignment cleared" };
}

/** Compliance / admin: edits one state's facts and sources. Any edit switches the state off until approved again. */
export function updateStateRoute(input: { routeId: string; patch: Partial<Pick<StateLegalRoute, "ceaStatus" | "stateLaw" | "healthAuthority" | "rateDisclosureRule" | "stateSchemes" | "grievanceChannels" | "sources" | "lastVerified">>; actor: string }): ActionResult {
  const route = getSnapshot().stateRoutes.find((entry) => entry.id === input.routeId);
  if (!route) return { ok: false, message: "State not found" };
  const p = input.patch ?? {};
  if (p.lastVerified !== undefined && p.lastVerified !== "" && !DAY.test(p.lastVerified)) return { ok: false, message: "Use a YYYY-MM-DD date for “last verified”" };
  if (p.ceaStatus && !["Central Act adopted", "State law", "Not adopted / unclear", "Needs verification"].includes(p.ceaStatus)) return { ok: false, message: "Unknown status" };
  if (p.sources?.some((source) => !/^https:\/\//.test(source))) return { ok: false, message: "Sources must be https links to official pages" };
  if (p.grievanceChannels?.some((c) => !c.name?.trim() || (c.url && !/^https:\/\//.test(c.url)))) return { ok: false, message: "Each complaint route needs a name and, if given, an https link" };
  mutateStore((draft) => {
    const target = draft.stateRoutes.find((entry) => entry.id === route.id);
    if (!target) return;
    Object.assign(target, {
      ...(p.ceaStatus ? { ceaStatus: p.ceaStatus } : {}),
      ...(p.stateLaw !== undefined ? { stateLaw: p.stateLaw.trim().slice(0, 300) || undefined } : {}),
      ...(p.healthAuthority !== undefined ? { healthAuthority: p.healthAuthority.trim().slice(0, 200) || undefined } : {}),
      ...(p.rateDisclosureRule !== undefined ? { rateDisclosureRule: p.rateDisclosureRule.trim().slice(0, 500) || undefined } : {}),
      ...(p.stateSchemes ? { stateSchemes: p.stateSchemes.map((s) => s.trim()).filter(Boolean).slice(0, 10) } : {}),
      ...(p.grievanceChannels ? { grievanceChannels: p.grievanceChannels.slice(0, 8).map((c) => ({ name: c.name.trim().slice(0, 150), url: c.url?.trim() || undefined, phone: c.phone?.trim().slice(0, 30) || undefined, note: c.note?.trim().slice(0, 300) || undefined })) } : {}),
      ...(p.sources ? { sources: p.sources.slice(0, 8) } : {}),
      ...(p.lastVerified !== undefined ? { lastVerified: p.lastVerified || undefined } : {}),
      enabled: false, counselApprovedBy: undefined, counselApprovedAt: undefined, updatedBy: input.actor, updatedAt: now(),
    });
    log(draft, "State legal route edited", `${route.state} — switched off until approved again`, input.actor);
  });
  return { ok: true, message: `${route.state} saved. It is hidden from patients until legal review approves it.` };
}

/** Records counsel's approval and shows the state's routes to patients. Needs sources, a check date and a second person. */
export function approveStateRoute(input: { routeId: string; counselName: string; note: string; actor: string }): ActionResult {
  const route = getSnapshot().stateRoutes.find((entry) => entry.id === input.routeId);
  if (!route) return { ok: false, message: "State not found" };
  if (!route.sources.length || !route.lastVerified) return { ok: false, message: "Add official sources and the date they were checked first" };
  if (!route.grievanceChannels.length) return { ok: false, message: "Add at least one complaint route first" };
  if (route.updatedBy && route.updatedBy === input.actor) return { ok: false, message: "A different person must approve the entry they did not edit" };
  if (!input.counselName?.trim() || !input.note?.trim()) return { ok: false, message: "Record who reviewed it (counsel) and what was checked" };
  mutateStore((draft) => {
    const target = draft.stateRoutes.find((entry) => entry.id === route.id);
    if (!target) return;
    Object.assign(target, { enabled: true, counselApprovedBy: input.counselName.trim().slice(0, 120), counselApprovedAt: now() });
    log(draft, "State legal route approved and shown to patients", `${route.state}: ${input.note.trim().slice(0, 300)} (approved by ${input.counselName.trim()}, recorded by ${input.actor})`, input.actor);
  });
  return { ok: true, message: `${route.state} is now shown to patients` };
}

export function disableStateRoute(input: { routeId: string; reason: string; actor: string }): ActionResult {
  const route = getSnapshot().stateRoutes.find((entry) => entry.id === input.routeId);
  if (!route) return { ok: false, message: "State not found" };
  if (!input.reason?.trim()) return { ok: false, message: "Give a reason" };
  mutateStore((draft) => {
    const target = draft.stateRoutes.find((entry) => entry.id === route.id);
    if (target) target.enabled = false;
    log(draft, "State legal route hidden", `${route.state}: ${input.reason.trim().slice(0, 300)}`, input.actor);
  });
  return { ok: true, message: `${route.state} is hidden from patients` };
}

/** Admin / compliance: records that a scheme entry was re-checked against its official source, or switches it off. */
export function verifySchemeRule(input: { schemeId: string; lastVerified: string; sourceVersion: string; officialUrl?: string; active: boolean; actor: string }): ActionResult {
  const rule = getSnapshot().schemeRules.find((entry) => entry.id === input.schemeId);
  if (!rule) return { ok: false, message: "Scheme not found" };
  if (!DAY.test(input.lastVerified ?? "")) return { ok: false, message: "Use a YYYY-MM-DD date" };
  if (!input.sourceVersion?.trim()) return { ok: false, message: "Name the source document / version checked" };
  if (input.officialUrl && !/^https:\/\//.test(input.officialUrl)) return { ok: false, message: "The official link must start with https://" };
  mutateStore((draft) => {
    const target = draft.schemeRules.find((entry) => entry.id === rule.id);
    if (!target) return;
    Object.assign(target, { lastVerified: input.lastVerified, sourceVersion: input.sourceVersion.trim().slice(0, 200), officialUrl: input.officialUrl?.trim() || target.officialUrl, active: !!input.active, updatedBy: input.actor, updatedAt: now() });
    log(draft, "Scheme entry verified", `${rule.name}: ${input.sourceVersion.trim()} (${input.lastVerified})${input.active ? "" : " — switched off"}`, input.actor);
  });
  return { ok: true, message: `${rule.name} updated` };
}

/** Admin: a banner shown to everyone (planned maintenance, delays, an outage). Empty message clears it. */
export function setServiceNotice(input: { message: string; level: "info" | "warning" | "outage"; actor: string }): ActionResult {
  const message = input.message?.trim().slice(0, 300) ?? "";
  if (message && !["info", "warning", "outage"].includes(input.level)) return { ok: false, message: "Choose a level" };
  mutateStore((draft) => {
    draft.serviceNotice = message ? { message, level: input.level, setBy: input.actor, setAt: now() } : undefined;
    log(draft, message ? "Service notice shown" : "Service notice cleared", message || "—", input.actor);
  });
  return { ok: true, message: message ? "Notice is now shown to everyone" : "Notice cleared" };
}
