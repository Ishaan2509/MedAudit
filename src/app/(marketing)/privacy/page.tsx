import type { Metadata } from "next";
import { InfoPage } from "@/components/landing/InfoPage";
import { PolicyBody } from "@/components/landing/PolicyBody";
import { PRIVACY_EMAIL } from "@/components/landing/site";
import { getPageContent } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Privacy Policy", description: "How Daavios collects, uses, shares and protects your information. Available in English and Hindi.", path: "/privacy" });

export default async function PrivacyPolicyPage() {
  const [c, site] = await Promise.all([getPageContent("privacy"), getPageContent("site")]);
  return (
    <InfoPage eyebrow="Legal" title={c.title}>
      <PolicyBody c={c} email={site.email || PRIVACY_EMAIL} />
    </InfoPage>
  );
}
