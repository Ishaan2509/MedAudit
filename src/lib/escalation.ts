// Insurer escalation guide (PRD FR-024, FR-025). Pure function: dates are YYYY-MM-DD in India time, the rule values come
// from the admin-maintained deadline rules, and every step says which rule and source it relies on. It explains a route;
// it does not decide that a complaint will be admitted or succeed.
import type { AuditCase, ClaimTimeline, DeadlineRule } from "./engine/store-core.ts";

export type StepState = "done" | "due" | "waiting" | "available" | "not-available" | "closed";
export interface EscalationStep {
  key: "grievance" | "insurer-reply" | "bima-bharosa" | "ombudsman";
  title: string;
  state: StepState;
  detail: string;
  /** Calculated date shown to the user, YYYY-MM-DD. */
  date?: string;
  dateLabel?: string;
  rule?: Pick<DeadlineRule, "label" | "source" | "lastVerified" | "value">;
}

const DAY = 86_400_000;
export function addDays(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}
const ruleOf = (rules: DeadlineRule[], key: DeadlineRule["key"]) => rules.find((rule) => rule.key === key && rule.active);
const cite = (rule?: DeadlineRule) => rule && { label: rule.label, source: rule.source, lastVerified: rule.lastVerified, value: rule.value };

/** The disputed amount we can show without guessing: the insurer's deductions as the patient or staff recorded them. */
export function disputedAmount(item: Pick<AuditCase, "insurance">) {
  const insurance = item.insurance;
  if (!insurance) return undefined;
  const value = insurance.amountClaimed - insurance.amountSettled;
  return value > 0 ? value : undefined;
}

export function escalationSteps(item: Pick<AuditCase, "insurance">, timeline: ClaimTimeline | undefined, rules: DeadlineRule[], today: string): EscalationStep[] {
  const t = timeline ?? ({} as Partial<ClaimTimeline>);
  const response = ruleOf(rules, "insurer-grievance-response");
  const opens = ruleOf(rules, "ombudsman-window-opens");
  const closes = ruleOf(rules, "ombudsman-window-closes");
  const limit = ruleOf(rules, "ombudsman-amount-limit");
  const steps: EscalationStep[] = [];

  steps.push(t.grievanceSubmittedAt
    ? { key: "grievance", title: "Written grievance to the insurer", state: "done", detail: "You recorded sending a written grievance to the insurer's grievance redressal officer. Keep the acknowledgement or reference number.", date: t.grievanceSubmittedAt, dateLabel: "Sent" }
    : { key: "grievance", title: "Written grievance to the insurer", state: "due", detail: "Start with the insurer's grievance redressal officer (details are on the policy document and the insurer's website). Use the grievance letter on the resolution page, keep a copy, and record the date you send it here." });

  if (t.grievanceSubmittedAt) {
    const target = response ? addDays(t.grievanceSubmittedAt, response.value) : undefined;
    steps.push(t.insurerReplyAt
      ? { key: "insurer-reply", title: "Insurer's reply", state: "done", detail: t.replySatisfactory ? "You recorded that the reply resolved the matter." : "You recorded a reply that did not resolve the matter.", date: t.insurerReplyAt, dateLabel: "Received", rule: cite(response) }
      : { key: "insurer-reply", title: "Insurer's reply", state: target && today > target ? "due" : "waiting", detail: target && today > target ? "The response target has passed without a recorded reply. You can follow up with the insurer and consider the next steps below." : "Waiting for the insurer's reply. Record the date it arrives.", date: target, dateLabel: "Response target", rule: cite(response) });

    steps.push({ key: "bima-bharosa", title: "IRDAI Bima Bharosa portal", state: t.replySatisfactory ? "closed" : "available", detail: t.replySatisfactory ? "Not needed: you recorded the reply as resolving the matter." : "If the insurer does not resolve the grievance, you can register it on IRDAI's Bima Bharosa grievance portal, which forwards it to the insurer and tracks it. This is optional and does not replace the Ombudsman route." });

    const amount = disputedAmount(item);
    const noReplyEnds = opens ? addDays(t.grievanceSubmittedAt, opens.value) : undefined;
    const start = t.insurerReplyAt && !t.replySatisfactory ? t.insurerReplyAt : !t.insurerReplyAt ? noReplyEnds : undefined;
    const end = start && closes ? addDays(start, closes.value) : undefined;
    const blockers: string[] = [];
    if (t.replySatisfactory) blockers.push("you recorded the insurer's reply as resolving the matter");
    if (t.pendingElsewhere) blockers.push("you recorded that the same matter is pending before a court, consumer commission or arbitrator");
    if (limit && amount !== undefined && amount > limit.value) blockers.push(`the recorded disputed amount is above the ₹${limit.value.toLocaleString("en-IN")} limit`);
    let state: StepState; let detail: string;
    if (blockers.length) { state = "not-available"; detail = `The Ombudsman route does not appear to apply because ${blockers.join(" and ")}.`; }
    else if (!start) { state = "waiting"; detail = "Record the insurer's reply (or its absence) to see when the Ombudsman route opens."; }
    else if (today < start) { state = "waiting"; detail = "The Ombudsman can consider a complaint once the insurer rejects the grievance, gives an unsatisfactory reply, or does not reply within the no-reply period."; }
    else if (end && today > end) { state = "closed"; detail = "The time limit appears to have passed based on the dates recorded. Check the dates, and ask the Ombudsman office whether a late complaint can be considered."; }
    else { state = "available"; detail = "You can complain to the Insurance Ombudsman for your area, free of charge. Attach the grievance, the insurer's reply (if any) and the evidence pack. The Ombudsman decides whether the complaint is admissible."; }
    steps.push({ key: "ombudsman", title: "Insurance Ombudsman", state, detail, date: state === "waiting" ? start : end, dateLabel: state === "waiting" ? "Opens" : "Last day (calculated)", rule: cite(state === "waiting" ? opens : closes) });
  }
  return steps;
}
