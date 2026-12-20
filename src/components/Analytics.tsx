"use client";
// Loads Google Analytics 4 once the visitor accepts, and asks them first with a small banner.
// Nothing loads, and no banner shows, until NEXT_PUBLIC_GA_ID is set. Staff screens are never measured.
import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSyncExternalStore } from "react";
import { GA_ID, getConsent, isTrackedPath, setConsent, subscribeConsent } from "@/lib/analytics";

const UNKNOWN = "unknown" as const;

export function Analytics() {
  const pathname = usePathname();
  // "unknown" while rendering on the server, so the banner never flashes before the saved choice is read.
  const consent = useSyncExternalStore(subscribeConsent, getConsent, () => UNKNOWN);
  if (!GA_ID || !isTrackedPath(pathname) || consent === UNKNOWN) return null;

  if (consent === "granted") {
    return <>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`} strategy="afterInteractive" />
      <Script id="ga4-init" strategy="afterInteractive">{`
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
window.gtag = gtag;
gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
gtag('js', new Date());
gtag('config', ${JSON.stringify(GA_ID)}, { allow_google_signals: false, allow_ad_personalization_signals: false });
`}</Script>
    </>;
  }
  if (consent === "denied") return null;

  return (
    <div role="region" aria-label="Analytics cookies" className="fixed inset-x-3 bottom-3 z-[60] mx-auto max-w-2xl rounded-2xl border border-[#dce7e1] bg-white p-4 text-sm text-[#26352f] shadow-lg sm:flex sm:items-center sm:gap-4">
      <p className="flex-1 leading-6">
        May we use Google Analytics cookies to see how people use this site? We never send your name, bills or health details.{" "}
        <Link href="/privacy" className="font-semibold text-[#1e7a5f] underline underline-offset-4">Privacy policy</Link>
      </p>
      <div className="mt-3 flex gap-2 sm:mt-0">
        <button type="button" onClick={() => setConsent("denied")} className="rounded-xl border border-[#dce7e1] px-4 py-2 font-semibold text-[#52635d]">No thanks</button>
        <button type="button" onClick={() => setConsent("granted")} className="rounded-xl bg-[#1e7a5f] px-4 py-2 font-semibold text-white">Accept</button>
      </div>
    </div>
  );
}

/** A link that lets a visitor see the banner again and change their answer (used in the site footer). */
export function AnalyticsChoiceLink({ className }: { className?: string }) {
  if (!GA_ID) return null;
  return <button type="button" onClick={() => setConsent(null)} className={className}>Cookie choices</button>;
}
