/** Shared constants for the public marketing site. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://medaudit12.vercel.app").replace(/\/+$/, "");

/** Existing app routes the marketing site links into. Registration is the "create account" mode of /login. */
export const ROUTES = {
  login: "/login",
  signup: "/login?mode=signup",
} as const;

export const NAV_LINKS = [
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#features", label: "Features" },
  { href: "/#for-patients", label: "For Patients" },
  { href: "/#faqs", label: "FAQs" },
  { href: "/blog", label: "Blog" },
] as const;

/** Where people send privacy requests. Set NEXT_PUBLIC_PRIVACY_EMAIL (a real, monitored address) before launch; nothing is invented here. */
export const PRIVACY_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || undefined;
/** Shown at the top of the policy. Change it, and the version, whenever the policy text changes. */
export const PRIVACY_UPDATED = "9 December 2026";
export const PRIVACY_VERSION = "1.0";
