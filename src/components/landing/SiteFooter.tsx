import type { Content } from "@/lib/cms/schema";
import { InstallApp } from "@/components/pwa/InstallApp";
import { AnalyticsChoiceLink } from "@/components/Analytics";
import Link from "next/link";
import { Logo } from "./Logo";
import { ROUTES } from "./site";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/services", label: "Services and pricing" },
      { href: "/#how-it-works", label: "How It Works" },
      { href: "/#sample-report", label: "Sample Report" },
      { href: "/faqs", label: "FAQs" },
      { href: "/guides/check-hospital-bill", label: "Bill checking guide" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About us" },
      { href: "/blog", label: "Blog and insights" },
      { href: "/partners", label: "Clients and partners" },
      { href: "/testimonials", label: "Testimonials" },
      { href: "/careers", label: "Careers" },
      { href: "/contact", label: "Contact" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
      { href: ROUTES.login, label: "Login" },
    ],
  },
] as const;

const SOCIAL = [["linkedin", "LinkedIn"], ["twitter", "X"], ["instagram", "Instagram"], ["facebook", "Facebook"], ["youtube", "YouTube"]] as const;

export function SiteFooter({ site }: { site: Content }) {
  const social = SOCIAL.filter(([key]) => site[key]);
  return (
    <footer className="border-t border-forest/10 bg-white">
      <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_2fr]">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-6 text-ink-muted">
              {site.footerAbout}
            </p>
            <address className="mt-4 space-y-1 text-sm not-italic leading-6 text-ink-muted">
              {site.email ? <a href={`mailto:${site.email}`} className="block hover:text-forest">{site.email}</a> : null}
              {site.phone ? <a href={`tel:${String(site.phone).replace(/[^+\d]/g, "")}`} className="block hover:text-forest">{site.phone}</a> : null}
              {site.address ? <span className="block whitespace-pre-line">{site.address}</span> : null}
            </address>
            {social.length ? <ul className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-forest">{social.map(([key, label]) => <li key={key}><a href={site[key]} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{label}</a></li>)}</ul> : null}
            <div className="mt-5"><InstallApp /></div>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink">{column.title}</h2>
                <ul className="mt-4 space-y-3">
                  {column.links.map((link) => (
                    <li key={link.href}>
                      <Link href={link.href} className="text-sm text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>
        <div className="mt-12 rounded-2xl bg-ivory p-5 text-xs leading-5 text-ink-muted">
          <p>
            <strong className="font-semibold text-ink">Medical and financial disclaimer.</strong>{" "}
            {site.disclaimer}
          </p>
        </div>
        <p className="mt-6 text-xs text-ink-muted">
          © {new Date().getFullYear()} Daavios. Sample data shown on this site is fictional.{" "}
          <AnalyticsChoiceLink className="underline underline-offset-4 hover:text-forest" />
        </p>
      </div>
    </footer>
  );
}
