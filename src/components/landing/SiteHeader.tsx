import Link from "next/link";
import { Logo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { NAV_LINKS, ROUTES } from "./site";
import { HeaderTone } from "./HeaderTone";

export function SiteHeader() {
  return (
    <header data-site-header className="site-header sticky top-0 z-50 border-b border-[var(--hdr-border)] bg-[var(--hdr-bg)] backdrop-blur-md transition-colors duration-300">
      <HeaderTone />
      <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Logo tone="auto" />
        <nav aria-label="Main" className="hidden xl:block">
          <ul className="flex items-center gap-5">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="whitespace-nowrap rounded text-sm font-medium text-[var(--hdr-fg)] hover:text-[var(--hdr-strong)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--hdr-strong)]">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden items-center gap-2 xl:flex">
          <Link href={ROUTES.login} className="rounded-full px-4 py-2 text-sm font-semibold text-[var(--hdr-strong)] hover:bg-[var(--hdr-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]">
            Login
          </Link>
          <Link href={ROUTES.signup} className="whitespace-nowrap rounded-full bg-[var(--hdr-cta-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--hdr-cta-fg)] shadow-[0_6px_18px_rgba(22,78,64,0.2)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]">
            Get Started
          </Link>
        </div>
        <MobileNav />
      </div>
    </header>
  );
}
