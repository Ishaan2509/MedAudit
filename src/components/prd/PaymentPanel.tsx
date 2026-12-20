"use client";
// Expert-review fee: clear disclosure, then Razorpay Checkout. Payment details are entered only on Razorpay's own form.
import { useState } from "react";
import { act } from "@/lib/actions";
import { apiCall, apiResultCall } from "@/lib/remote";
import { analytics } from "@/lib/analytics";
import type { AuditCase } from "@/lib/engine/store-core";
import { Badge, Notice, Section, danger, formValues, input, primary, show } from "./ui";

type Checkout = { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void };
declare global { interface Window { Razorpay?: new (options: Record<string, unknown>) => Checkout } }
const inr = (v: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(v);

function loadCheckout() {
  return new Promise<boolean>((resolve) => {
    if (window.Razorpay) return resolve(true);
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(true); script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function PaymentPanel({ item }: { item: AuditCase }) {
  const p = item.payment;
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  if (!p || p.status === "not required") return null;
  if (p.status !== "due") return <Notice tone="ok">Expert-review fee: <b>{p.status}</b>{p.status === "paid" && p.paidAt ? ` on ${p.paidAt}` : ""}{p.status === "waived" ? " — no payment needed" : ""}.</Notice>;
  const pay = async () => {
    setBusy(true);
    const order = await apiCall<{ orderId: string; amount: number; keyId: string; description: string }>("/payments/orders", { method: "POST", body: JSON.stringify({ caseId: item.id }) });
    if (!order.data) { setBusy(false); show({ ok: false, message: order.message ?? "Could not start the payment" }); return; }
    if (!(await loadCheckout()) || !window.Razorpay) { setBusy(false); show({ ok: false, message: "The payment window could not load. Check your connection." }); return; }
    const checkout = new window.Razorpay({
      key: order.data.keyId, order_id: order.data.orderId, amount: order.data.amount, currency: "INR", name: "Daavios", description: order.data.description,
      notes: { caseId: item.id }, theme: { color: "#1e7a5f" },
      handler: async (r: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
        const result = await apiResultCall("/payments/verify", { method: "POST", body: JSON.stringify({ caseId: item.id, orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }) });
        if (result.ok) analytics.feePaid(r.razorpay_order_id, order.data!.amount / 100);
        show(result); setBusy(false);
      },
      modal: { ondismiss: () => setBusy(false) },
    });
    checkout.on("payment.failed", (r) => { setBusy(false); show({ ok: false, message: r.error?.description ?? "The payment did not go through" }); });
    checkout.open();
  };
  return <Section title="Expert review fee" hint="The automated checks are free. A Daavios analyst's expert review of your bill, with a reviewed report, has a one-time fee.">
    <div className="flex flex-wrap items-center gap-3"><p className="text-2xl font-semibold text-[#164d40]">{inr(p.amount)}</p><Badge tone="warn">due</Badge></div>
    <ul className="mt-3 list-disc pl-5 text-sm text-[#52635d]">
      <li>One payment for this case, including GST if applicable. No success fee, no subscription.</li>
      <li>It pays for the review work, not for any outcome: we cannot promise a refund, discount or claim settlement.</li>
      <li>If we cannot review the case (for example, the documents cannot be read), the fee is refunded in full.</li>
      <li>Card, UPI and bank details are entered only on Razorpay&apos;s secure form; Daavios never sees them.</li>
    </ul>
    <label className="mt-3 flex items-start gap-2 text-sm"><input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-1"/>I have read the above.</label>
    <button type="button" disabled={!agreed || busy} onClick={() => void pay()} className={primary + " mt-3"}>{busy ? "Opening payment…" : `Pay ${inr(p.amount)}`}</button>
    <p className="mt-2 text-xs text-[#718079]">Cannot pay right now? Use the “Help paying” tab or contact us; we can waive the fee in cases of hardship.</p>
  </Section>;
}

/** Staff: payment status with waiver and refund recording. */
export function StaffPaymentControls({ item, actor }: { item: AuditCase; actor: string }) {
  const p = item.payment;
  if (!p || p.status === "not required") return null;
  return <div className="rounded-xl border border-[#e8efeb] p-3 text-sm">
    <p>Expert-review fee {inr(p.amount)}: <Badge tone={p.status === "due" ? "warn" : "ok"}>{p.status}</Badge> {p.paymentId ? <span className="text-xs text-[#718079]">payment {p.paymentId}</span> : null}{p.waivedReason ? <span className="text-xs text-[#718079]"> · {p.waivedReason}</span> : null}</p>
    {p.status === "due" ? <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); show(await act.waivePayment({ caseId: item.id, reason: formValues(e.currentTarget).reason, actor })); }}><input name="reason" required placeholder="Reason for waiving" aria-label="Reason for waiving" className={input}/><button className={primary}>Waive fee</button></form> : null}
    {p.status === "paid" ? <form className="mt-2 flex gap-2" onSubmit={async (e) => { e.preventDefault(); show(await act.recordRefund({ caseId: item.id, reference: formValues(e.currentTarget).reference, actor })); }}><input name="reference" required placeholder="Refund reference from the Razorpay dashboard" aria-label="Refund reference" className={input}/><button className={danger}>Record refund</button></form> : null}
  </div>;
}
