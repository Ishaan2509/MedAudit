/** Shared constants for the public marketing site. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.daavios.cv").replace(/\/+$/, "");

/** Existing app routes the marketing site links into. Registration is the "create account" mode of /login. */
export const ROUTES = {
  login: "/login",
  signup: "/login?mode=signup",
} as const;

export const NAV_LINKS = [
  { href: "/", label: "Home" },
  { href: "/about", label: "About" },
  { href: "/services", label: "Services" },
  { href: "/blog", label: "Blog" },
  { href: "/partners", label: "Partners" },
  { href: "/testimonials", label: "Testimonials" },
  { href: "/careers", label: "Careers" },
  { href: "/faqs", label: "FAQs" },
  { href: "/contact", label: "Contact" },
] as const;

/** Where people send privacy requests. Set NEXT_PUBLIC_PRIVACY_EMAIL (a real, monitored address) before launch; nothing is invented here. */
export const PRIVACY_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_EMAIL?.trim() || undefined;
