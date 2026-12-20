// What the public pricing shows when an admin has not typed a price on the service itself.
// The expert-review amount comes from the same setting that decides what Razorpay charges (EXPERT_REVIEW_FEE_INR), and
// counts only when payments are really on (the backend turns payments on only with Razorpay keys and a fee above zero),
// so the website can never advertise a fee that is not charged.

export function expertReviewFeeInr(): number {
  const fee = Number(process.env.EXPERT_REVIEW_FEE_INR);
  const paymentsOn = !!process.env.RAZORPAY_KEY_ID && !!process.env.RAZORPAY_KEY_SECRET;
  return paymentsOn && Number.isFinite(fee) && fee > 0 ? Math.round(fee) : 0;
}

const inr = (amount: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(amount);

type Priced = { title?: unknown; price?: unknown; priceNote?: unknown };

/** The price and note to show for one service: the admin's text if there is any, else the standard one. */
export function priceFor(service: Priced): { price: string; note: string } {
  const typed = typeof service.price === "string" ? service.price.trim() : "";
  const typedNote = typeof service.priceNote === "string" ? service.priceNote.trim() : "";
  if (typed) return { price: typed, note: typedNote };
  const isExpert = /expert review/i.test(String(service.title ?? ""));
  if (isExpert) {
    const fee = expertReviewFeeInr();
    return fee
      ? { price: `${inr(fee)} per case`, note: typedNote || "One-time fee for one case, shown before you pay. Not tied to any outcome." }
      : { price: "Free", note: typedNote };
  }
  return { price: "Free", note: typedNote };
}
