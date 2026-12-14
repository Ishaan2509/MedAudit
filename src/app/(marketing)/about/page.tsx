import type { Metadata } from "next";
import { JsonLd } from "@/components/seo/JsonLd";
import { GUIDE } from "@/lib/guide";
import { ORGANIZATION_ID, absoluteUrl, breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { InfoPage } from "@/components/landing/InfoPage";

export const metadata: Metadata = pageMetadata({ title: "About", description: "Why MedAudit exists and the principles behind its evidence-backed medical bill reviews for patients in India.", path: "/about" });

export default function AboutPage() {
  return (
    <InfoPage eyebrow="About" title="About MedAudit">
      <JsonLd data={graph(organization, { "@type": "AboutPage", url: absoluteUrl("/about"), name: "About MedAudit", about: { "@id": ORGANIZATION_ID } }, breadcrumbs([{ name: "About", path: "/about" }]))} />
      <p>
        MedAudit is an India-focused medical bill audit service. It helps patients and caregivers understand hospital bills, check charges against supporting records, make sense of insurance deductions and prepare clear, evidence-backed questions for hospitals and insurers.
      </p>
      <h2>What is a medical bill audit?</h2>
      <p>
        A medical bill audit is a line-by-line check of a hospital bill against the records behind it. It looks for arithmetic errors, wrong quantities, duplicate charges and package overlaps, and separates charges that are supported from those that need clarification or more evidence.{" "}
        <Link href={GUIDE.path} className="font-semibold text-forest underline underline-offset-4">{GUIDE.title}</Link>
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
