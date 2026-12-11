import { createHmac, timingSafeEqual } from "node:crypto";

/** Razorpay Orders API and signature checks (no SDK). Test keys (rzp_test_…) work the same way as live keys. */
export interface PaymentProvider {
  keyId: string;
  createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }): Promise<{ id: string; amount: number; currency: string }>;
  /** Signature returned to the browser by Checkout: HMAC-SHA256(order_id|payment_id, key secret). */
  verifyCheckout(orderId: string, paymentId: string, signature: string): boolean;
  /** Webhook signature: HMAC-SHA256(raw body, webhook secret). */
  verifyWebhook(rawBody: Buffer, signature: string): boolean;
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export class RazorpayClient implements PaymentProvider {
  constructor(readonly keyId: string, private readonly keySecret: string, private readonly webhookSecret?: string) {}
  async createOrder(input: { amountPaise: number; receipt: string; notes: Record<string, string> }) {
    const response = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${this.keyId}:${this.keySecret}`).toString("base64")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: input.amountPaise, currency: "INR", receipt: input.receipt.slice(0, 40), notes: input.notes }),
      signal: AbortSignal.timeout(15_000),
    });
    const json = await response.json().catch(() => ({})) as { id?: string; amount?: number; currency?: string; error?: { description?: string } };
    if (!response.ok || !json.id) throw new Error(`Razorpay responded ${response.status}: ${json.error?.description ?? ""}`.slice(0, 300));
    return { id: json.id, amount: json.amount ?? input.amountPaise, currency: json.currency ?? "INR" };
  }
  verifyCheckout(orderId: string, paymentId: string, signature: string) {
    return same(createHmac("sha256", this.keySecret).update(`${orderId}|${paymentId}`).digest("hex"), signature);
  }
  verifyWebhook(rawBody: Buffer, signature: string) {
    if (!this.webhookSecret) return false;
    return same(createHmac("sha256", this.webhookSecret).update(rawBody).digest("hex"), signature);
  }
}
