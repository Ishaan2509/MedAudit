import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage, PlaceholderNotice } from "@/components/landing/InfoPage";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "MedAudit privacy policy.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPolicyPage() {
  return (
    <InfoPage eyebrow="Legal" title="Privacy Policy">
      <PlaceholderNotice>
        Our full Privacy Policy is being prepared with legal review and has not been published yet. This page is a placeholder and is not a legal policy.
      </PlaceholderNotice>
      <p>
        Until it is published, the{" "}
        <Link href="/#privacy" className="font-semibold text-forest underline underline-offset-4">privacy section on our home page</Link>{" "}
        explains how uploaded documents are handled, who can access them, how AI-assisted processing is used and how consent works.
      </p>
    </InfoPage>
  );
}
