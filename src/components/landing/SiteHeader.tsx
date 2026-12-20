import Link from "next/link";
import { Logo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { NAV_LINKS } from "./site";
import { AccountLinks } from "./AccountLinks";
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
          <AccountLinks variant="desktop" />
        </div>
        <MobileNav />
      </div>
    </header>
  );
}
