import { Manrope } from "next/font/google";
import Link from "next/link";
import { SiteHeader } from "@/components/landing/SiteHeader";
import { SiteFooter } from "@/components/landing/SiteFooter";
import { getPageContent } from "@/lib/server/api-bundle";

const manrope = Manrope({ variable: "--font-manrope", subsets: ["latin"], display: "swap" });

// Rendered for each visit, so a change saved in the admin panel is on the website at once.
export const dynamic = "force-dynamic";

/** Public, customer-facing pages. The signed-in app (patient and admin areas) keeps its own layouts. */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const site = await getPageContent("site");
  return (
    <div className={`${manrope.variable} landing-root min-h-screen bg-ivory font-display text-ink`}>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-forest focus:shadow">
        Skip to content
      </a>
      {site.announcementOn && site.announcementText ? (
        <p className="relative z-50 bg-[#0e2f27] px-5 py-2.5 text-center text-sm font-semibold text-white">
          {site.announcementLink ? <Link href={site.announcementLink} className="underline underline-offset-4">{site.announcementText}</Link> : site.announcementText}
        </p>
      ) : null}
      <SiteHeader />
      <main id="main">{children}</main>
      <SiteFooter site={site} />
    </div>
  );
}
