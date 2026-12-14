import { InstallApp } from "@/components/pwa/InstallApp";
import Link from "next/link";
import { Logo } from "./Logo";
import { ROUTES } from "./site";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#how-it-works", label: "How It Works" },
      { href: "/#features", label: "Features" },
      { href: "/#sample-report", label: "Sample Report" },
      { href: "/#faqs", label: "FAQs" },
      { href: "/guides/check-hospital-bill", label: "Bill checking guide" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/blog", label: "Blog" },
      { href: "/contact", label: "Contact" },
      { href: ROUTES.login, label: "Login" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/terms", label: "Terms of Service" },
    ],
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-t border-forest/10 bg-white">
      <div className="mx-auto w-full max-w-6xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.4fr_2fr]">
          <div className="max-w-sm">
            <Logo />
            <p className="mt-4 text-sm leading-6 text-ink-muted">
              MedAudit helps patients and caregivers in India understand hospital bills, review insurance deductions and prepare evidence-backed questions for hospitals and insurers.
            </p>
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
            MedAudit provides bill review and decision support only. It is not medical, legal, insurance or financial advice, and it does not replace advice from your doctor, insurer or a qualified professional. Findings describe what the available documents show; a flagged item is not proof of an error or wrongdoing. MedAudit does not guarantee savings, refunds or any outcome with a hospital or insurer, and it never contacts them on your behalf without your approval. Never delay emergency or necessary medical care to review a bill.
          </p>
        </div>
        <p className="mt-6 text-xs text-ink-muted">© {new Date().getFullYear()} MedAudit. Sample data shown on this site is fictional.</p>
      </div>
    </footer>
  );
}
