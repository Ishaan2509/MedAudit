import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/landing/InfoPage";

export const metadata: Metadata = {
  title: "About MedAudit",
  description: "Why MedAudit exists and the principles behind its evidence-backed medical bill reviews for patients in India.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return (
    <InfoPage eyebrow="About" title="About MedAudit">
      <p>
        MedAudit is an India-focused medical bill audit service. It helps patients and caregivers understand hospital bills, check charges against supporting records, make sense of insurance deductions and prepare clear, evidence-backed questions for hospitals and insurers.
      </p>
      <h2>Our principles</h2>
      <ul className="list-disc space-y-2 pl-5">
        <li>Evidence before accusation: every flag shows why it was raised and which record supports it.</li>
        <li>A reference price is used only when it genuinely applies to the hospital, treatment, location and date.</li>
        <li>AI assists; deterministic rules and trained human reviewers validate.</li>
        <li>You stay in control of every communication with a hospital or insurer.</li>
        <li>No guaranteed savings, and never a reason to delay necessary medical care.</li>
      </ul>
      <p>
        <Link href="/#how-it-works" className="font-semibold text-forest underline underline-offset-4">See how MedAudit works</Link>
      </p>
    </InfoPage>
  );
}
