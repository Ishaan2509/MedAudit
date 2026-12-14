import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { InfoPage } from "@/components/landing/InfoPage";
import { PolicyBody } from "@/components/landing/PolicyBody";

export const metadata: Metadata = pageMetadata({ title: "Privacy Policy", description: "How MedAudit collects, uses, shares and protects your information. Available in English and Hindi.", path: "/privacy" });

export default function PrivacyPolicyPage() {
  return (
    <InfoPage eyebrow="Legal" title="Privacy Policy">
      <PolicyBody />
    </InfoPage>
  );
}
