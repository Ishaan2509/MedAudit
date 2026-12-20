// Google Analytics 4. The tag loads only after the visitor accepts analytics cookies (see Analytics.tsx), never on staff
// screens, and events carry no names, emails, bill amounts or health details: only what kind of step happened.

/** The GA4 measurement ID ("G-XXXXXXX"), set in the hosting environment. Without it nothing loads. */
export const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim() || undefined;

export type Consent = "granted" | "denied";
const CONSENT_KEY = "daavios-analytics-consent";
const listeners = new Set<() => void>();

declare global {
  interface Window { gtag?: (...args: unknown[]) => void; dataLayer?: unknown[] }
}

export function getConsent(): Consent | null {
  if (typeof window === "undefined") return null;
  try { const value = window.localStorage.getItem(CONSENT_KEY); return value === "granted" || value === "denied" ? value : null; }
  catch { return null; }
}

export function setConsent(value: Consent | null) {
  try { if (value) window.localStorage.setItem(CONSENT_KEY, value); else window.localStorage.removeItem(CONSENT_KEY); } catch { /* private mode */ }
  // Withdrawing consent after the tag has loaded: tell Google to stop setting cookies for the rest of this visit.
  if (value !== "granted") window.gtag?.("consent", "update", { analytics_storage: "denied" });
  listeners.forEach((listener) => listener());
}

export function subscribeConsent(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Staff and admin screens are never measured. */
export const isTrackedPath = (pathname: string | null | undefined) => !!pathname && !pathname.startsWith("/admin");

type Params = Record<string, string | number | boolean | undefined>;

/** Sends one GA4 event. Does nothing when GA is not configured, consent was not given, or on staff screens. */
export function track(event: string, params: Params = {}) {
  if (typeof window === "undefined" || !GA_ID || !window.gtag || getConsent() !== "granted" || !isTrackedPath(window.location.pathname)) return;
  window.gtag("event", event, params);
}

// The events the site sends. Names follow GA4's recommended events where one exists, so GA's standard reports pick them up.
export const analytics = {
  /** A new account. method: "email" or "google". */
  signUp: (method: "email" | "google") => track("sign_up", { method }),
  /** A bill was submitted for audit: the main conversion. */
  caseSubmitted: (caseType?: string) => track("generate_lead", { lead_source: "new_audit", case_type: caseType }),
  /** The expert-review fee was paid. */
  feePaid: (transactionId: string, amountInr: number) => track("purchase", { transaction_id: transactionId, value: amountInr, currency: "INR", item_name: "Expert review" }),
  /** A public enquiry (contact form) was sent. */
  enquirySent: (topic?: string) => track("contact_submitted", { topic }),
  /** The patient sent feedback about the service. */
  feedbackSent: (kind: string) => track("feedback_submitted", { kind }),
};
