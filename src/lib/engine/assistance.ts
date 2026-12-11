// Financial assistance and negotiation support (PRD FR-028 – FR-032, Journey E) and urgent safety flags.
// Framework-free; shared by the browser demo and the Express API. Nothing here decides eligibility or promises an
// outcome: screening results are "potentially relevant", the provider or scheme authority decides.
import { getSnapshot, mutateStore, now, dateOnly, type ActionResult, type AuditCase } from "./store-core.ts";
import type { AssistanceAnswers, AssistanceRecord, PaymentPlan, SafetyFlag, SchemeRule, SchemeScreeningResult } from "./prd-types.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const CLOSED = ["Resolved", "Closed — No Action"];
const caseOf = (caseId: string) => getSnapshot().cases.find((item) => item.id === caseId);
function event(draft: AuditCase, title: string, detail: string, actor: string, type: "patient" | "analyst" | "system" = "patient") {
  draft.events.unshift({ id: id("EV"), title, detail, actor, timestamp: now(), type });
}
const INCOME_LABEL: Record<NonNullable<AssistanceAnswers["monthlyHouseholdIncome"]>, string> = {
  "under-10k": "under ₹10,000 a month", "10k-25k": "₹10,000–25,000 a month", "25k-50k": "₹25,000–50,000 a month", "50k-1L": "₹50,000–1,00,000 a month", "over-1L": "over ₹1,00,000 a month",
};

/** FR-030 feature flag for FR-029 (P1): assisted negotiation stays off until operations and counsel approve it. */
export function negotiationEnabled() {
  return typeof process !== "undefined" && process.env?.NEXT_PUBLIC_FEATURE_ASSISTED_NEGOTIATION === "true";
}

// ───────── Scheme screening (FR-030) ─────────
/** Pure: matches the answers against each active rule. Unknown answers never rule a scheme out. */
export function screenSchemes(rules: SchemeRule[], answers: AssistanceAnswers): SchemeScreeningResult[] {
  return rules.filter((rule) => rule.active && (rule.states.includes("All India") || (!!answers.state && rule.states.includes(answers.state)))).map((rule) => {
    const m = rule.match; const reasons: string[] = []; let mismatch = false; let matched = 0; let unknown = 0;
    const check = (label: string, ok: boolean | undefined) => { if (ok === undefined) { unknown++; reasons.push(`${label}: not answered — needs checking`); } else if (ok) { matched++; reasons.push(`${label}: matches`); } else { mismatch = true; reasons.push(`${label}: does not appear to match`); } };
    if (m.minAge !== undefined || m.maxAge !== undefined) check("Age", answers.ageOfPatient === undefined ? undefined : answers.ageOfPatient >= (m.minAge ?? 0) && answers.ageOfPatient <= (m.maxAge ?? 200));
    if (m.employment) check("Employment", !answers.employment || answers.employment === "other" ? undefined : m.employment.includes(answers.employment));
    if (m.incomeBands) check("Household income", answers.monthlyHouseholdIncome ? m.incomeBands.includes(answers.monthlyHouseholdIncome) : undefined);
    if (m.rationCards) check("Ration card", answers.rationCard ? m.rationCards.includes(answers.rationCard) : undefined);
    if (m.pmjayCard !== undefined) check("Ayushman card", !answers.pmjayCard || answers.pmjayCard === "unsure" ? undefined : (answers.pmjayCard === "yes") === m.pmjayCard);
    if (m.hospitalTypes) check("Hospital type", !answers.hospitalType || answers.hospitalType === "unsure" ? undefined : m.hospitalTypes.includes(answers.hospitalType));
    // PM-JAY: holding a card is itself a strong signal even when income / ration card answers differ.
    if (rule.id === "SCH-PMJAY" && answers.pmjayCard === "yes") { mismatch = false; matched++; reasons.unshift("You said you have an Ayushman card"); }
    if (!rule.lastVerified) reasons.push("This entry has not yet been re-checked against the official source");
    const verdict: SchemeScreeningResult["verdict"] = mismatch ? "unlikely" : matched > 0 && unknown === 0 && rule.lastVerified ? "potentially relevant" : matched > 0 ? "potentially relevant" : "needs manual verification";
    return { schemeId: rule.id, verdict, reasons };
  }).sort((a, b) => ["potentially relevant", "needs manual verification", "unlikely"].indexOf(a.verdict) - ["potentially relevant", "needs manual verification", "unlikely"].indexOf(b.verdict));
}

function cleanAnswers(raw: AssistanceAnswers): AssistanceAnswers {
  const age = Number(raw.ageOfPatient);
  const size = Number(raw.householdSize);
  return {
    state: raw.state?.trim().slice(0, 60) || undefined,
    ageOfPatient: Number.isInteger(age) && age >= 0 && age <= 120 ? age : undefined,
    employment: raw.employment || undefined, monthlyHouseholdIncome: raw.monthlyHouseholdIncome || undefined,
    rationCard: raw.rationCard || undefined, pmjayCard: raw.pmjayCard || undefined, hospitalType: raw.hospitalType || undefined,
    householdSize: Number.isInteger(size) && size > 0 && size <= 30 ? size : undefined,
  };
}

export function saveAssistanceScreening(input: { caseId: string; answers: AssistanceAnswers; consent: boolean; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (!input.consent) return { ok: false, message: "Your consent is needed to use these answers for scheme screening" };
  const answers = cleanAnswers(input.answers ?? {});
  const results = screenSchemes(getSnapshot().schemeRules ?? [], answers);
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.assistance = { ...(target.assistance ?? {}), consentAt: target.assistance?.consentAt ?? now(), answers, screenedAt: now(), results };
    event(target, "Assistance options screened", `${results.filter((r) => r.verdict === "potentially relevant").length} potentially relevant option(s). The patient consented to the use of their answers for this purpose.`, input.actor);
  });
  return { ok: true, message: "Options updated. These are not eligibility decisions." };
}

/** Withdraws consent: removes the answers, results and hardship details (the payment plan, a separate request, stays). */
export function clearAssistanceData(input: { caseId: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.assistance = target.assistance?.paymentPlan ? { paymentPlan: target.assistance.paymentPlan } : undefined;
    event(target, "Assistance answers deleted", "The patient withdrew consent; screening answers and the hardship request were removed.", input.actor);
  });
  return { ok: true, message: "Your answers were deleted" };
}

// ───────── Hardship / charity request (FR-031) ─────────
export function hardshipLetter(item: Pick<AuditCase, "id" | "hospital" | "patient" | "billAmount" | "treatment">, h: NonNullable<AssistanceRecord["hardship"]>) {
  const kind = h.requestType === "discount" ? "a discount on the balance" : h.requestType === "charity-review" ? "consideration under your free / concessional treatment (charity) scheme" : "a financial hardship review";
  const income = h.includeIncome && h.incomeBand ? `\nMy household${h.householdSize ? ` of ${h.householdSize} people` : ""} has an income of ${INCOME_LABEL[h.incomeBand]}.` : "";
  return `To: The Billing Manager / Medical Social Worker, ${item.hospital}\n\nSubject: Request for ${kind} — bill for ${item.patient} (MedAudit reference ${item.id}; please add the hospital bill or IP number)\n\nDear Sir or Madam,\n\nI am writing to ask, respectfully, for ${kind} for the bill of ${new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(item.billAmount)} for ${item.treatment}.\n\n${h.circumstances.trim()}${income}\n\nWhat I am asking for: ${h.requestedRemedy.trim()}\n\nI can provide supporting documents if your process requires them. This request is made without accepting any charge that is separately under review, and I understand the decision is the hospital's.\n\nThank you for considering it.\n\nRegards,\n${item.patient}\n[phone / email]`;
}

export function saveHardshipRequest(input: { caseId: string; requestType: "discount" | "charity-review" | "hardship-review"; householdSize?: number; incomeBand?: AssistanceAnswers["monthlyHouseholdIncome"]; circumstances: string; requestedRemedy: string; includeIncome: boolean; letter?: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (CLOSED.includes(item.status)) return { ok: false, message: "A closed case cannot be edited" };
  if (!["discount", "charity-review", "hardship-review"].includes(input.requestType)) return { ok: false, message: "Choose what you are asking for" };
  const circumstances = input.circumstances?.trim() ?? ""; const remedy = input.requestedRemedy?.trim() ?? "";
  if (circumstances.length < 20) return { ok: false, message: "Describe your circumstances in a sentence or two (only what you are comfortable sharing)" };
  if (!remedy) return { ok: false, message: "Say what you are asking the hospital for" };
  const size = Number(input.householdSize);
  const base = { requestType: input.requestType, householdSize: Number.isInteger(size) && size > 0 && size <= 30 ? size : undefined, incomeBand: input.includeIncome ? input.incomeBand : undefined, circumstances: circumstances.slice(0, 2000), requestedRemedy: remedy.slice(0, 500), includeIncome: !!input.includeIncome, updatedAt: now() };
  const generated = hardshipLetter(item, { ...base, letter: "" });
  const letter = input.letter?.trim() ? input.letter.trim().slice(0, 8000) : generated;
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.assistance = { ...(target.assistance ?? {}), hardship: { ...base, letter } };
    event(target, "Hardship request drafted", `${input.requestType}; income ${input.includeIncome ? "included" : "not included"}.`, input.actor);
  });
  return { ok: true, message: "Draft saved. Approve it when you are ready to send it yourself." };
}

export function approveHardshipLetter(input: { caseId: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item?.assistance?.hardship) return { ok: false, message: "Save a hardship request first" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target?.assistance?.hardship) return;
    target.assistance.hardship.approvedAt = now(); target.assistance.hardship.approvedBy = input.actor;
    event(target, "Hardship letter approved by the patient", "MedAudit does not send it; the patient sends it to the hospital.", input.actor);
  });
  return { ok: true, message: "Approved. Send it to the hospital yourself and keep a copy." };
}

// ───────── Payment plan (FR-032) ─────────
const addMonths = (iso: string, months: number) => {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, last));
  return target.toISOString().slice(0, 10);
};

/**
 * Pure: an installment schedule computed in paise, so the instalments always add up exactly. Reducing-balance
 * interest at the stated annual rate, equal monthly instalments, the last one absorbing rounding.
 */
export function computePaymentPlan(input: { principal: number; months: number; annualInterestPercent: number; upfrontFee: number; firstDueDate: string }): Omit<PaymentPlan, "letter" | "status" | "updatedAt"> | { error: string } {
  const P = Math.round(Number(input.principal) * 100);
  const n = Math.trunc(Number(input.months));
  const rate = Number(input.annualInterestPercent);
  const fee = Math.round(Number(input.upfrontFee || 0) * 100);
  if (!Number.isFinite(P) || P <= 0 || P > 1e11) return { error: "Enter the balance you want to pay in instalments" };
  if (!Number.isInteger(n) || n < 1 || n > 60) return { error: "Choose between 1 and 60 monthly instalments" };
  if (!Number.isFinite(rate) || rate < 0 || rate > 36) return { error: "Interest must be between 0% and 36% a year" };
  if (!Number.isFinite(fee) || fee < 0 || fee > P) return { error: "The upfront fee cannot be negative or more than the balance" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.firstDueDate ?? "")) return { error: "Choose the first due date" };
  const r = rate / 1200;
  const emi = r === 0 ? Math.floor(P / n) : Math.round((P * r) / (1 - (1 + r) ** -n));
  let balance = P; let interestTotal = 0;
  const schedule: PaymentPlan["schedule"] = [];
  for (let i = 1; i <= n; i++) {
    const interest = Math.round(balance * r);
    const principal = i === n ? balance : Math.min(balance, emi - interest);
    balance -= principal; interestTotal += interest;
    schedule.push({ number: i, dueDate: addMonths(input.firstDueDate, i - 1), principal: principal / 100, interest: interest / 100, amount: (principal + interest) / 100 });
  }
  const totalPaise = P + interestTotal + fee;
  return {
    principal: P / 100, months: n, annualInterestPercent: rate, upfrontFee: fee / 100, firstDueDate: input.firstDueDate, schedule,
    totalInterest: interestTotal / 100, totalPayable: totalPaise / 100,
    assumptions: [
      rate === 0 ? "No interest." : `Interest at ${rate}% a year on the reducing balance, charged monthly.`,
      fee ? `An upfront fee of ₹${(fee / 100).toLocaleString("en-IN")} is added once.` : "No upfront fee.",
      "Equal monthly instalments; the last one is adjusted for rounding.",
      "This is an estimate for discussion. The hospital or lender sets the actual terms, which must be confirmed in writing.",
    ],
  };
}

const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);
export function paymentPlanLetter(item: Pick<AuditCase, "id" | "hospital" | "patient">, plan: Omit<PaymentPlan, "letter" | "status" | "updatedAt">) {
  return `To: The Billing Manager, ${item.hospital}\n\nSubject: Request for a payment plan — bill for ${item.patient} (MedAudit reference ${item.id}; please add the bill or IP number)\n\nDear Sir or Madam,\n\nI would like to pay the outstanding balance of ${inr(plan.principal)} in ${plan.months} monthly instalment(s) of about ${inr(plan.schedule[0]?.amount ?? 0)}, starting on ${plan.firstDueDate}${plan.annualInterestPercent ? `, with interest at ${plan.annualInterestPercent}% a year as you may require` : ", without interest"}. The total would be ${inr(plan.totalPayable)}.\n\nPlease confirm in writing whether you can agree to this, or tell me what arrangement you can offer. Please also confirm that the account will not be referred for collection while the agreed instalments are paid.\n\nRegards,\n${item.patient}\n[phone / email]`;
}

export function savePaymentPlan(input: { caseId: string; principal: number; months: number; annualInterestPercent: number; upfrontFee: number; firstDueDate: string; letter?: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (CLOSED.includes(item.status)) return { ok: false, message: "A closed case cannot be edited" };
  const plan = computePaymentPlan(input);
  if ("error" in plan) return { ok: false, message: plan.error };
  const letter = input.letter?.trim() ? input.letter.trim().slice(0, 8000) : paymentPlanLetter(item, plan);
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.assistance = { ...(target.assistance ?? {}), paymentPlan: { ...plan, letter, status: "draft", updatedAt: now() } };
    event(target, "Payment plan drafted", `${plan.months} instalment(s), total ${inr(plan.totalPayable)}.`, input.actor);
  });
  return { ok: true, message: "Payment plan saved as a draft" };
}

/** Requested → agreed / declined. "Agreed" needs the provider's written confirmation uploaded to the case. */
export function updatePaymentPlanStatus(input: { caseId: string; status: "requested" | "agreed by provider" | "declined by provider"; providerConfirmationDocumentId?: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  const plan = item?.assistance?.paymentPlan;
  if (!item || !plan) return { ok: false, message: "Save a payment plan first" };
  if (!["requested", "agreed by provider", "declined by provider"].includes(input.status)) return { ok: false, message: "Unknown status" };
  if (input.status === "agreed by provider") {
    const doc = getSnapshot().documents.find((d) => d.id === input.providerConfirmationDocumentId && d.caseId === item.id);
    if (!doc) return { ok: false, message: "Upload the hospital's written confirmation to the case and select it" };
  }
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    const p = target?.assistance?.paymentPlan;
    if (!target || !p) return;
    p.status = input.status; p.statusUpdatedAt = now();
    if (input.status === "requested") p.approvedAt = p.approvedAt ?? now();
    if (input.providerConfirmationDocumentId) p.providerConfirmationDocumentId = input.providerConfirmationDocumentId;
    event(target, "Payment plan status updated", input.status, input.actor);
  });
  return { ok: true, message: `Payment plan marked “${input.status}”` };
}

// ───────── Negotiation scripts (FR-028) ─────────
export interface NegotiationScript { id: string; audience: string; title: string; when: string; lines: string[]; avoid: string[] }
/** Pure: neutral, factual call / visit scripts built only from what is recorded on the case. */
export function negotiationScripts(item: Pick<AuditCase, "id" | "hospital" | "caseType" | "billAmount">, items: Array<{ description: string; amountAtIssue?: number }>): NegotiationScript[] {
  const list = items.slice(0, 5).map((entry) => `“${entry.description}”${entry.amountAtIssue ? ` (about ${inr(entry.amountAtIssue)})` : ""}`).join(", ") || "the items in my report";
  const avoid = ["Accusing anyone of fraud or overcharging", "Threatening legal action or social media", "Agreeing to anything on the spot — ask for it in writing", "Sharing more personal or medical detail than needed"];
  const scripts: NegotiationScript[] = [
    { id: "hospital-clarify", audience: "Hospital billing desk", title: "Ask for an explanation of specific charges", when: "Before paying, or when you have the itemised bill", avoid,
      lines: [`Hello, I am calling about the bill for MedAudit reference ${item.id}. Could you give me the bill / IP number you have on file?`, `I would like to understand a few charges: ${list}.`, "Could you tell me what each one was for, and which record supports it?", "If any of them was added by mistake, could you issue a corrected itemised bill?", "Could you please send me your answer by email or in writing? Who should I follow up with, and by when?"] },
    { id: "hospital-discount", audience: "Hospital billing manager / medical social worker", title: "Ask about a discount, charity scheme or payment plan", when: "If the balance is difficult to pay", avoid,
      lines: ["I want to settle this bill but paying it in full at once is difficult for my family.", "Does the hospital have a concession, charity or free-treatment scheme, and how do I apply?", "Would you consider a discount, or a payment plan in monthly instalments?", "What documents would you need from me?", "Could you confirm whatever we agree in writing?"] },
  ];
  if (["Cashless insurance claim", "Reimbursement", "Rejected or partially settled claim"].includes(item.caseType)) {
    scripts.push({ id: "insurer-deductions", audience: "Insurer / TPA helpline", title: "Ask why amounts were deducted", when: "After a settlement or rejection letter", avoid,
      lines: ["I am calling about my claim. My claim number is [claim number].", "The settlement shows deductions I do not understand. For each one, could you tell me the reason and the policy clause and page relied on?", "What documents would let you reconsider them?", "Please share a reference number for this call, and how I can raise a written grievance if needed."] });
  }
  return scripts;
}

// ───────── Assisted negotiation authorization (FR-029, feature-flagged) ─────────
export function grantNegotiationAuthorization(input: { caseId: string; scope: string[]; recipients: string[]; days: number; signedName: string; feeDisclosureAccepted: boolean; actor: string }): ActionResult {
  if (!negotiationEnabled()) return { ok: false, message: "Assisted negotiation is not available yet" };
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  const scope = (input.scope ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 10);
  const recipients = (input.recipients ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 5);
  const days = Math.trunc(Number(input.days));
  if (!scope.length || !recipients.length) return { ok: false, message: "Choose what we may discuss and with whom" };
  if (!(days >= 1 && days <= 90)) return { ok: false, message: "Authorization can last 1 to 90 days" };
  if (!input.feeDisclosureAccepted) return { ok: false, message: "Please read and accept the fee disclosure" };
  if (input.signedName?.trim().toLowerCase() !== item.patient.trim().toLowerCase() && input.signedName?.trim().toLowerCase() !== input.actor.trim().toLowerCase()) return { ok: false, message: "Type your full name exactly as on the case to sign" };
  const expires = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.negotiationAuthorizations = [{ id: id("AUTH"), scope, recipients, expiresAt: expires, feeDisclosure: "No success fee is charged for assisted negotiation. Any expert-review fee is shown before payment.", signedName: input.signedName.trim(), signedAt: now() }, ...(target.negotiationAuthorizations ?? [])];
    event(target, "Negotiation authorization signed", `May contact: ${recipients.join(", ")}. About: ${scope.join("; ")}. Until ${expires}.`, input.actor);
  });
  return { ok: true, message: `Authorization recorded until ${expires}. You can revoke it at any time.` };
}

export function revokeNegotiationAuthorization(input: { caseId: string; authorizationId: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  const auth = item?.negotiationAuthorizations?.find((entry) => entry.id === input.authorizationId);
  if (!item || !auth) return { ok: false, message: "Authorization not found" };
  if (auth.revokedAt) return { ok: true, message: "Already revoked" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    const a = target?.negotiationAuthorizations?.find((entry) => entry.id === auth.id);
    if (!target || !a) return;
    a.revokedAt = now();
    event(target, "Negotiation authorization revoked", "Staff may no longer contact anyone on the patient's behalf under it.", input.actor);
  });
  return { ok: true, message: "Revoked" };
}

export function recordOutboundCommunication(input: { caseId: string; authorizationId: string; channel: "Phone" | "Email" | "Letter" | "In person" | "Portal"; recipient: string; summary: string; approvedScriptId?: string; actor: string }): ActionResult {
  if (!negotiationEnabled()) return { ok: false, message: "Assisted negotiation is not available yet" };
  const item = caseOf(input.caseId);
  const auth = item?.negotiationAuthorizations?.find((entry) => entry.id === input.authorizationId);
  if (!item || !auth) return { ok: false, message: "Authorization not found" };
  if (auth.revokedAt) return { ok: false, message: "This authorization was revoked" };
  if (auth.expiresAt < new Date().toISOString().slice(0, 10)) return { ok: false, message: "This authorization has expired" };
  if (!auth.recipients.some((r) => r.toLowerCase() === input.recipient?.trim().toLowerCase())) return { ok: false, message: "That recipient is not covered by the patient's authorization" };
  if (!input.summary?.trim()) return { ok: false, message: "Record what was said or sent" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.outboundCommunications = [{ id: id("COM"), authorizationId: auth.id, at: now(), by: input.actor, channel: input.channel, recipient: input.recipient.trim(), summary: input.summary.trim().slice(0, 2000), approvedScriptId: input.approvedScriptId }, ...(target.outboundCommunications ?? [])];
    event(target, `Contacted ${input.recipient.trim()} on the patient's behalf`, `${input.channel}: ${input.summary.trim().slice(0, 300)}`, input.actor, "analyst");
  });
  return { ok: true, message: "Communication recorded on the case" };
}

// ───────── Urgent safety concern ─────────
export function raiseSafetyFlag(input: { caseId: string; kind: SafetyFlag["kind"]; detail: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (!["Urgent care / discharge", "Coercion or threat", "Other safety concern"].includes(input.kind)) return { ok: false, message: "Choose the kind of concern" };
  if (!input.detail?.trim()) return { ok: false, message: "Tell us briefly what is happening" };
  mutateStore((draft) => {
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (!target) return;
    target.safetyFlags = [{ id: id("SAFE"), raisedBy: input.actor, raisedAt: now(), kind: input.kind, detail: input.detail.trim().slice(0, 1000), status: "Open" }, ...(target.safetyFlags ?? [])];
    target.priority = "High";
    event(target, "Urgent safety concern reported", input.kind, input.actor);
    draft.notifications.unshift({ id: id("N"), caseId: target.id, title: "Urgent safety concern on a case", text: `${input.kind} reported on case ${target.id}. Review it now.`, unread: true, date: dateOnly(now()), recipientId: "staff-team" });
  });
  return { ok: true, message: "Reported. The review team will look at it first. If anyone is in danger, call 112 now." };
}

export function handleSafetyFlag(input: { caseId: string; flagId: string; note: string; actor: string }): ActionResult {
  const item = caseOf(input.caseId);
  const flag = item?.safetyFlags?.find((entry) => entry.id === input.flagId);
  if (!item || !flag) return { ok: false, message: "Concern not found" };
  if (!input.note?.trim()) return { ok: false, message: "Record what was done" };
  mutateStore((draft) => {
    const f = draft.cases.find((entry) => entry.id === item.id)?.safetyFlags?.find((entry) => entry.id === flag.id);
    if (!f) return;
    Object.assign(f, { status: "Handled", handledBy: input.actor, handledAt: now(), handlingNote: input.note.trim().slice(0, 1000) });
    const target = draft.cases.find((entry) => entry.id === item.id);
    if (target) event(target, "Safety concern handled", input.note.trim().slice(0, 300), input.actor, "analyst");
  });
  return { ok: true, message: "Marked as handled" };
}
