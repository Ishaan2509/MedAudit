import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import { InfoPage, PlaceholderNotice } from "@/components/landing/InfoPage";

export const metadata: Metadata = pageMetadata({ title: "Terms of Service", description: "MedAudit terms of service.", path: "/terms", noindex: true });

export default function TermsPage() {
  return (
    <InfoPage eyebrow="Legal" title="Terms of Service">
      <PlaceholderNotice>
        Our Terms of Service are being prepared with legal review and have not been published yet. This page is a placeholder and is not a legal agreement.
      </PlaceholderNotice>
      <p>
        MedAudit provides bill review and decision support only. It is not medical, legal, insurance or financial advice, and it does not guarantee savings or any outcome with a hospital or insurer.
      </p>
    </InfoPage>
  );
}
