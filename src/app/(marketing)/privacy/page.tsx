import type { Metadata } from "next";
import { InfoPage } from "@/components/landing/InfoPage";
import { PolicyBody } from "@/components/landing/PolicyBody";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How MedAudit collects, uses, shares and protects your information. Available in English and Hindi.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPolicyPage() {
  return (
    <InfoPage eyebrow="Legal" title="Privacy Policy">
      <PolicyBody />
    </InfoPage>
  );
}
