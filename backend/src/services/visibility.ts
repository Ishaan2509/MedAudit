import type { StoreSnapshot } from "../../../src/lib/engine/store-core.ts";
import { EMPTY_SNAPSHOT, hasCaseAccess } from "../../../src/lib/engine/store-core.ts";
import type { AuthUser } from "../../../src/lib/actions-meta.ts";
import { staffSeesCase } from "../../../src/lib/staff-permissions.ts";

/**
 * What each role may read. Staff see everything. A patient receives ONLY their own cases and the records that belong to
 * them; internal material (other patients, reference rates, internal audit log, analyst notes in other cases) is never sent.
 */
export function visibleSnapshot(snapshot: StoreSnapshot, user: AuthUser): StoreSnapshot {
  if (user.role === "staff") {
    // Analysts and insurance specialists see their assigned cases and the unassigned queue only.
    const hidden = new Set(snapshot.cases.filter((item) => !staffSeesCase(user.staffRole, user.id, item.assignedStaffIds)).map((item) => item.id));
    if (!hidden.size) return snapshot;
    const keep = <T extends { caseId?: string }>(items: T[]) => items.filter((item) => !item.caseId || !hidden.has(item.caseId));
    return { ...snapshot, cases: snapshot.cases.filter((item) => !hidden.has(item.id)), documents: keep(snapshot.documents), findings: keep(snapshot.findings), lineItems: keep(snapshot.lineItems), evidenceLinks: keep(snapshot.evidenceLinks), evidenceRequests: keep(snapshot.evidenceRequests), auditChecks: keep(snapshot.auditChecks), auditReviews: keep(snapshot.auditReviews), billVersions: keep(snapshot.billVersions), reportSnapshots: keep(snapshot.reportSnapshots), lineCorrections: keep(snapshot.lineCorrections), feedback: keep(snapshot.feedback ?? []), notifications: keep(snapshot.notifications), auditLogs: snapshot.auditLogs.filter((log) => ![...hidden].some((caseId) => log.detail?.includes(caseId))) };
  }
  // Own cases plus cases shared through an active caregiver grant (FR-004). Revocation and expiry apply on the next request.
  const mine = new Set(snapshot.cases.filter((item) => hasCaseAccess(item, user.id)).map((item) => item.id));
  const own = <T extends { caseId?: string }>(items: T[]) => items.filter((item) => item.caseId !== undefined && mine.has(item.caseId));
  return {
    ...EMPTY_SNAPSHOT,
    cases: snapshot.cases.filter((item) => mine.has(item.id)),
    documents: own(snapshot.documents),
    findings: own(snapshot.findings),
    lineItems: own(snapshot.lineItems),
    notifications: snapshot.notifications.filter((item) => item.recipientId === user.id),
    evidenceLinks: own(snapshot.evidenceLinks),
    evidenceRequests: own(snapshot.evidenceRequests),
    auditChecks: own(snapshot.auditChecks),
    auditReviews: own(snapshot.auditReviews),
    billVersions: own(snapshot.billVersions),
    reportSnapshots: own(snapshot.reportSnapshots),
    lineCorrections: own(snapshot.lineCorrections),
    feedback: own(snapshot.feedback ?? []),
    // Public escalation/deadline rules (sources and dates) are shown to patients for their reminders.
    deadlineRules: snapshot.deadlineRules ?? [],
    // Public programme information: active scheme rules, retention schedule, and only the states counsel has enabled.
    schemeRules: (snapshot.schemeRules ?? []).filter((rule) => rule.active),
    stateRoutes: (snapshot.stateRoutes ?? []).filter((route) => route.enabled),
    retentionRules: snapshot.retentionRules ?? [],
    serviceNotice: snapshot.serviceNotice,
    // evidencePolicies, rateRules, packageRules, auditLogs: internal only
  };
}
