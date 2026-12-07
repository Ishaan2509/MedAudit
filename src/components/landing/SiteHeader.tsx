import Link from "next/link";
import { Logo } from "./Logo";
import { MobileNav } from "./MobileNav";
import { NAV_LINKS, ROUTES } from "./site";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 border-b border-forest/10 bg-ivory/90 backdrop-blur-md supports-[backdrop-filter]:bg-ivory/75">
      <div className="mx-auto flex h-[72px] w-full max-w-6xl items-center justify-between gap-6 px-5 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="hidden lg:block">
          <ul className="flex items-center gap-8">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <Link href={link.href} className="rounded text-sm font-medium text-ink-muted hover:text-forest focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-forest">
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="hidden items-center gap-3 lg:flex">
          <Link href={ROUTES.login} className="rounded-full px-4 py-2 text-sm font-semibold text-forest hover:bg-sage-soft/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
            Login
          </Link>
          <Link href={ROUTES.signup} className="rounded-full bg-forest px-5 py-2.5 text-sm font-semibold text-white shadow-[0_6px_18px_rgba(22,78,64,0.2)] hover:bg-[#0f3b30] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
            Get Started
          </Link>
        </div>
        <MobileNav />
      </div>
    </header>
  );
}
