// Expert-review fee (PRD pricing; free preliminary scan, paid expert review). The server talks to the payment
// provider; these actions only record what it confirmed. No card or bank details ever reach MedAudit.
import { getSnapshot, mutateStore, now, type ActionResult } from "./store-core.ts";

const id = (prefix: string) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const inr = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);
function event(caseId: string, title: string, detail: string, actor: string) {
  mutateStore((draft) => { draft.cases.find((c) => c.id === caseId)?.events.unshift({ id: id("EV"), title, detail, actor, timestamp: now(), type: "system" }); });
}

/** Server-only: when a case is accepted and a fee is configured, the expert review becomes payable. */
export function setPaymentDue(input: { caseId: string; amount: number; description: string }): ActionResult {
  const item = getSnapshot().cases.find((c) => c.id === input.caseId);
  if (!item) return { ok: false, message: "Case not found" };
  if (item.payment && item.payment.status !== "not required") return { ok: true, message: "Payment already set up" };
  if (!(input.amount > 0)) return { ok: true, message: "No fee" };
  mutateStore((draft) => {
    const target = draft.cases.find((c) => c.id === item.id);
    if (target) target.payment = { status: "due", amount: Math.round(input.amount), currency: "INR", description: input.description.slice(0, 200), updatedAt: now() };
  });
  event(item.id, "Expert-review fee due", `${inr(input.amount)}. The expert review starts once it is paid.`, "Billing");
  return { ok: true, message: "Fee due" };
}

/** Server-only: an order was created with the provider for this case. */
export function recordPaymentOrder(input: { caseId: string; orderId: string }): ActionResult {
  const item = getSnapshot().cases.find((c) => c.id === input.caseId);
  if (!item?.payment || item.payment.status !== "due") return { ok: false, message: "No fee is due on this case" };
  mutateStore((draft) => { const p = draft.cases.find((c) => c.id === item.id)?.payment; if (p) { p.orderId = input.orderId; p.updatedAt = now(); } });
  return { ok: true, message: "Order created" };
}

/** Server-only: the provider confirmed the payment (checkout signature or webhook). Idempotent. */
export function markPaymentPaid(input: { caseId?: string; orderId: string; paymentId: string; amountPaise?: number }): ActionResult {
  const item = getSnapshot().cases.find((c) => c.payment?.orderId === input.orderId && (!input.caseId || c.id === input.caseId));
  if (!item?.payment) return { ok: false, message: "Order not found" };
  if (item.payment.status === "paid") return { ok: true, message: "Already recorded as paid" };
  if (input.amountPaise !== undefined && input.amountPaise !== item.payment.amount * 100) return { ok: false, message: "Paid amount does not match the fee" };
  mutateStore((draft) => {
    const target = draft.cases.find((c) => c.id === item.id);
    if (!target?.payment) return;
    Object.assign(target.payment, { status: "paid", paymentId: input.paymentId, paidAt: now(), updatedAt: now() });
    target.nextAction = "Expert review can start";
  });
  event(item.id, "Expert-review fee paid", `${inr(item.payment.amount)} · payment ${input.paymentId}`, "Billing");
  return { ok: true, message: "Payment received. Thank you — the expert review can now start." };
}

/** Admin / case manager: waive the fee (hardship, goodwill, service problem). */
export function waivePayment(input: { caseId: string; reason: string; actor: string }): ActionResult {
  const item = getSnapshot().cases.find((c) => c.id === input.caseId);
  if (!item?.payment || item.payment.status !== "due") return { ok: false, message: "No unpaid fee on this case" };
  if (!input.reason?.trim()) return { ok: false, message: "Record why the fee is waived" };
  mutateStore((draft) => { const p = draft.cases.find((c) => c.id === item.id)?.payment; if (p) Object.assign(p, { status: "waived", waivedBy: input.actor, waivedReason: input.reason.trim().slice(0, 300), updatedAt: now() }); });
  event(item.id, "Expert-review fee waived", input.reason.trim().slice(0, 300), input.actor);
  return { ok: true, message: "Fee waived" };
}

/** Admin: records a refund made in the provider's dashboard (MedAudit does not move money itself). */
export function recordRefund(input: { caseId: string; reference: string; actor: string }): ActionResult {
  const item = getSnapshot().cases.find((c) => c.id === input.caseId);
  if (!item?.payment || item.payment.status !== "paid") return { ok: false, message: "Only a paid fee can be refunded" };
  if (!input.reference?.trim()) return { ok: false, message: "Enter the refund reference from the payment dashboard" };
  mutateStore((draft) => { const p = draft.cases.find((c) => c.id === item.id)?.payment; if (p) Object.assign(p, { status: "refunded", updatedAt: now(), waivedReason: `Refund ${input.reference.trim().slice(0, 80)}` }); });
  event(item.id, "Expert-review fee refunded", input.reference.trim().slice(0, 80), input.actor);
  return { ok: true, message: "Refund recorded" };
}
