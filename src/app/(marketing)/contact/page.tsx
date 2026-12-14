import type { Metadata } from "next";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { InfoPage, PlaceholderNotice } from "@/components/landing/InfoPage";

export const metadata: Metadata = pageMetadata({ title: "Contact", description: "How to reach MedAudit about your medical bill review.", path: "/contact", noindex: true });

export default function ContactPage() {
  return (
    <InfoPage eyebrow="Contact" title="Contact us">
      <PlaceholderNotice>
        Public contact details are being finalised and will be published here. This page is a placeholder.
      </PlaceholderNotice>
      <p>
        If you already have an account, the quickest way to reach us about a review is from your case.{" "}
        <Link href="/login" className="font-semibold text-forest underline underline-offset-4">Sign in to your account</Link>.
      </p>
      <p>
        Please do not send medical documents by any other channel. Upload them to your case, where access is controlled.
      </p>
    </InfoPage>
  );
}
