// Search and AI-answer metadata for the public pages: one place for page tags and schema.org data.
import type { Metadata } from "next";
import { SITE_URL } from "@/components/landing/site";

export const SITE_NAME = "MedAudit";
export const HOME_TITLE = "MedAudit — Understand Your Medical Bills";
export const SITE_DESCRIPTION =
  "Medical bill audit for patients in India. Upload your hospital bill and records for an evidence-backed hospital bill review, help with health insurance claim deductions, and clear next steps.";
/** The generated social preview (src/app/opengraph-image.tsx). */
const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "MedAudit: your medical bill deserves a second look." };

export const absoluteUrl = (path: string) => (path.startsWith("/") ? `${SITE_URL}${path}` : path);

/**
 * Title, description, canonical address and social tags for a public page. A page's openGraph replaces the parent's
 * as a whole in Next.js, so every field, the image included, is set here.
 */
export function pageMetadata({ title, description, path, noindex }: { title: string; description: string; path: string; noindex?: boolean }): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: SITE_NAME, locale: "en_IN", title, description, images: [OG_IMAGE] },
    twitter: { card: "summary_large_image", title, description, images: [OG_IMAGE.url] },
    ...(noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

export const ORGANIZATION_ID = `${SITE_URL}/#organization`;
export const WEBSITE_ID = `${SITE_URL}/#website`;

export const organization = {
  "@type": "Organization",
  "@id": ORGANIZATION_ID,
  name: SITE_NAME,
  url: `${SITE_URL}/`,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/icons/icon-512.png`, width: 512, height: 512 },
  description: "MedAudit is an India-focused medical bill audit service for patients and caregivers.",
  areaServed: { "@type": "Country", name: "India" },
};

export const breadcrumbs = (trail: { name: string; path: string }[]) => ({
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", path: "/" }, ...trail].map((item, index) => ({ "@type": "ListItem", position: index + 1, name: item.name, item: absoluteUrl(item.path) })),
});

export const graph = (...nodes: object[]) => ({ "@context": "https://schema.org", "@graph": nodes });
