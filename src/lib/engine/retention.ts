// Data deletion and retention (PRD privacy requirements, DPDP Act): patient-requested case deletion, retention-based
// purges, legal hold, and tombstones without personal details. Framework-free; shared by the browser demo and the API.
// The engine removes records from the workflow state and returns the ids of stored files the server must delete.
import { getSnapshot, mutateStore, now, type ActionResult, type AuditCase, type StoreSnapshot } from "./store-core.ts";
import { isoDay } from "./reminders.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const DAY_MS = 86_400_000;
const daysSince = (from: string | undefined, today: string) => (from ? Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) : 0);
const dayOf = (value?: string) => (value && /^\d{4}-\d{2}-\d{2}/.test(value) ? value.slice(0, 10) : isoDay(value));
export type PurgeResult = ActionResult & { documentIds?: string[]; purged?: string[] };

/** Removes everything personal about a case and leaves a tombstone (id, type, dates, status) for the audit trail. */
function purgeInDraft(draft: StoreSnapshot, item: AuditCase, reason: string, actor: string) {
  const documentIds = draft.documents.filter((d) => d.caseId === item.id).map((d) => d.id);
  const drop = <T extends { caseId?: string }>(list: T[]) => list.filter((entry) => entry.caseId !== item.id);
  draft.documents = drop(draft.documents); draft.lineItems = drop(draft.lineItems); draft.findings = drop(draft.findings);
  draft.evidenceLinks = drop(draft.evidenceLinks); draft.evidenceRequests = drop(draft.evidenceRequests); draft.auditChecks = drop(draft.auditChecks);
  draft.auditReviews = drop(draft.auditReviews); draft.billVersions = drop(draft.billVersions); draft.reportSnapshots = drop(draft.reportSnapshots);
  draft.lineCorrections = drop(draft.lineCorrections); draft.notifications = drop(draft.notifications); draft.feedback = drop(draft.feedback ?? []);
  const tombstone: AuditCase = {
    id: item.id, ownerId: "deleted", patient: "Deleted", hospital: "—", city: "—", treatment: "—", billAmount: 0,
    status: item.status, lastUpdated: item.lastUpdated, nextAction: "Deleted", caseType: item.caseType, submittedAt: item.submittedAt,
    priority: "Normal", deletedAt: now(),
    events: [{ id: id("EV"), title: "Case deleted", detail: reason, actor, timestamp: now(), type: "system" }],
  } as AuditCase;
  draft.cases = draft.cases.map((entry) => (entry.id === item.id ? tombstone : entry));
  draft.auditLogs.unshift({ id: id("LOG"), title: "Case data deleted", detail: `${item.id}: ${reason} (${documentIds.length} file(s))`, actor, timestamp: now(), type: "manager" });
  return documentIds;
}

/** The patient (account owner) deletes a case. Refused only while a legal hold applies. */
export function requestCaseDeletion(input: { caseId: string; confirm: boolean; actor: string }): PurgeResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item || item.deletedAt) return { ok: false, message: "Case not found" };
  if (!input.confirm) return { ok: false, message: "Confirm that you want to delete this case permanently" };
  if (item.legalHold) return { ok: false, message: "This case is under a legal hold and cannot be deleted yet. Contact us for details." };
  let documentIds: string[] = [];
  mutateStore((draft) => { documentIds = purgeInDraft(draft, item, "Deleted at the patient's request", input.actor); });
  return { ok: true, message: "The case and its files were deleted", documentIds, purged: [item.id] };
}

/** Compliance: delete a case now (e.g. a verified erasure request received another way). */
export function purgeCaseNow(input: { caseId: string; reason: string; actor: string }): PurgeResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item || item.deletedAt) return { ok: false, message: "Case not found" };
  if (item.legalHold) return { ok: false, message: "Release the legal hold first" };
  if (!input.reason?.trim()) return { ok: false, message: "Record why the case is being deleted" };
  let documentIds: string[] = [];
  mutateStore((draft) => { documentIds = purgeInDraft(draft, item, input.reason.trim().slice(0, 300), input.actor); });
  return { ok: true, message: "Case deleted", documentIds, purged: [item.id] };
}

export function setLegalHold(input: { caseId: string; hold: boolean; reason: string; actor: string }): ActionResult {
  const item = getSnapshot().cases.find((entry) => entry.id === input.caseId);
  if (!item || item.deletedAt) return { ok: false, message: "Case not found" };
  if (input.hold && !input.reason?.trim()) return { ok: false, message: "Record the reason for the hold (dispute, legal request, complaint)" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.legalHold = input.hold ? { by: input.actor, at: now(), reason: input.reason.trim().slice(0, 300) } : undefined;
    draft.auditLogs.unshift({ id: id("LOG"), title: input.hold ? "Legal hold placed" : "Legal hold released", detail: `${item.id}: ${input.reason?.trim() || "—"}`, actor: input.actor, timestamp: now(), type: "manager" });
  });
  return { ok: true, message: input.hold ? "Legal hold placed: the case will not be deleted" : "Legal hold released" };
}

export function updateRetentionRule(input: { ruleId: string; days: number; active: boolean; actor: string }): ActionResult {
  const rule = getSnapshot().retentionRules.find((entry) => entry.id === input.ruleId);
  if (!rule) return { ok: false, message: "Rule not found" };
  const days = Math.trunc(Number(input.days));
  const min = rule.category === "deleted-case tombstones" ? 365 : 30;
  if (!(days >= min && days <= 3650)) return { ok: false, message: `Choose between ${min} and 3650 days` };
  mutateStore((draft) => {
    const target = draft.retentionRules.find((entry) => entry.id === rule.id);
    if (!target) return;
    Object.assign(target, { days, active: !!input.active, updatedBy: input.actor, updatedAt: now() });
    draft.auditLogs.unshift({ id: id("LOG"), title: "Retention rule changed", detail: `${rule.category}: ${rule.days} → ${days} days${input.active ? "" : " (switched off)"}`, actor: input.actor, timestamp: now(), type: "manager" });
  });
  return { ok: true, message: "Retention rule saved" };
}

/** Pure: which cases the retention schedule deletes today, and which tombstones have expired. */
export function retentionDue(snap: Pick<StoreSnapshot, "cases" | "retentionRules">, today: string) {
  const rule = (category: string) => snap.retentionRules.find((r) => r.category === category && r.active);
  const closed = rule("case files after closure"), draftRule = rule("draft cases"), rejected = rule("intake-rejected cases"), tomb = rule("deleted-case tombstones");
  const purge: Array<{ caseId: string; ruleId: string }> = []; const expiredTombstones: string[] = [];
  for (const item of snap.cases) {
    if (item.deletedAt) { if (tomb && daysSince(dayOf(item.deletedAt), today) > tomb.days) expiredTombstones.push(item.id); continue; }
    if (item.legalHold) continue;
    const last = dayOf(item.closedAt) ?? dayOf(item.lastUpdated);
    if (closed && ["Resolved", "Closed — No Action"].includes(item.status) && daysSince(last, today) > closed.days) purge.push({ caseId: item.id, ruleId: closed.id });
    else if (draftRule && item.status === "Draft" && daysSince(dayOf(item.lastUpdated), today) > draftRule.days) purge.push({ caseId: item.id, ruleId: draftRule.id });
    else if (rejected && item.status === "Intake Rejected" && daysSince(dayOf(item.lastUpdated), today) > rejected.days) purge.push({ caseId: item.id, ruleId: rejected.id });
  }
  return { purge, expiredTombstones };
}

/** Server-only (daily cron): applies the retention schedule. */
export function runRetention(input: { today: string }): PurgeResult {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.today ?? "")) return { ok: false, message: "today must be YYYY-MM-DD" };
  const due = retentionDue(getSnapshot(), input.today);
  const documentIds: string[] = [];
  if (due.purge.length || due.expiredTombstones.length) mutateStore((draft) => {
    for (const { caseId, ruleId } of due.purge) {
      const item = draft.cases.find((entry) => entry.id === caseId);
      if (item) documentIds.push(...purgeInDraft(draft, item, `Retention schedule (${ruleId})`, "Retention scheduler"));
    }
    if (due.expiredTombstones.length) draft.cases = draft.cases.filter((entry) => !due.expiredTombstones.includes(entry.id));
  });
  return { ok: true, message: `${due.purge.length} case(s) deleted, ${due.expiredTombstones.length} tombstone(s) removed`, documentIds, purged: due.purge.map((p) => p.caseId) };
}
