/** Shared constants for the public marketing site. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://medaudit12.vercel.app").replace(/\/+$/, "");

/** Existing app routes the marketing site links into. Registration is the "create account" mode of /login. */
export const ROUTES = {
  login: "/login",
  signup: "/signup",
} as const;

export const NAV_LINKS = [
  { href: "/#how-it-works", label: "How It Works" },
  { href: "/#features", label: "Features" },
  { href: "/#for-patients", label: "For Patients" },
  { href: "/#faqs", label: "FAQs" },
] as const;
