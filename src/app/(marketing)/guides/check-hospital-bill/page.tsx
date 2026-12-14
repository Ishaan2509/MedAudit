import type { Metadata } from "next";
import { InfoPage } from "@/components/landing/InfoPage";
import { JsonLd } from "@/components/seo/JsonLd";
import { ReviewCta } from "@/components/seo/ReviewCta";
import { GUIDE } from "@/lib/guide";
import { ORGANIZATION_ID, absoluteUrl, breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: GUIDE.title, description: GUIDE.description, path: GUIDE.path });

const list = "list-disc space-y-2 pl-6";

/** Deadlines quoted here match DEFAULT_DEADLINE_RULES in the workflow engine; update both together. */
export default function CheckHospitalBillPage() {
  return (
    <InfoPage eyebrow="Guide" title={GUIDE.title}>
      <JsonLd data={graph(organization, {
        "@type": "Article", headline: GUIDE.title, description: GUIDE.description, url: absoluteUrl(GUIDE.path), mainEntityOfPage: absoluteUrl(GUIDE.path), inLanguage: "en-IN",
        datePublished: GUIDE.updated, dateModified: GUIDE.updated, image: [absoluteUrl("/opengraph-image")], author: { "@id": ORGANIZATION_ID }, publisher: { "@id": ORGANIZATION_ID },
      }, breadcrumbs([{ name: GUIDE.title, path: GUIDE.path }]))} />
      <p className="text-sm">Last updated <time dateTime={GUIDE.updated}>{GUIDE.updatedLabel}</time></p>
      <p>
        <strong className="text-ink">In short:</strong> get the itemised bill, check the arithmetic, look for repeated entries, compare quantities with your medical records, check what your package already includes, and ask the hospital in writing about anything that does not match. An unexplained charge is a question to ask, not proof of an error.
      </p>

      <h2>1. Collect the documents</h2>
      <ul className={list}>
        <li>The itemised bill (final or interim), not only the one-page summary.</li>
        <li>The discharge summary, prescriptions and investigation reports.</li>
        <li>Pharmacy issue and return slips, if you have them.</li>
        <li>Any signed package estimate, and your insurance policy and claim settlement letter.</li>
      </ul>

      <h2>2. Check the arithmetic</h2>
      <p>For each line, multiply quantity by rate. Then add the lines and compare the result with the total, after advances and discounts.</p>

      <h2>3. Look for duplicate charges</h2>
      <p>Look for the same test, procedure or item listed twice on one date. A repeat can be genuine, so check whether there are two orders or two reports.</p>

      <h2>4. Compare quantities with your records</h2>
      <p>Compare medicines and consumables billed with what was prescribed and recorded as given. Wastage or returns can explain a difference; ask for the return record.</p>

      <h2>5. Check the package terms</h2>
      <p>If you agreed to a package, ask whether items billed separately, such as consumables, were already included in it.</p>

      <h2>6. Ask the hospital in writing</h2>
      <p>Name the line, the date and the amount, say what your record shows, and attach the pages. Keep a copy.</p>

      <h2>What if my insurer deducted part of the claim?</h2>
      <p>Ask for the reason for each deduction and compare it with the policy clause. Many deductions follow the policy terms. If you disagree:</p>
      <ol className="list-decimal space-y-2 pl-6">
        <li>Send a written grievance to the insurer&rsquo;s grievance redressal officer. The IRDAI Master Circular on Protection of Policyholders&rsquo; Interests, 2024, gives 14 days as the target for resolving it.</li>
        <li>If it is not resolved, you can register it on IRDAI&rsquo;s <a className="font-semibold text-forest underline underline-offset-4" href="https://bimabharosa.irdai.gov.in/" rel="noopener noreferrer" target="_blank">Bima Bharosa portal</a>.</li>
        <li>You can complain to the Insurance Ombudsman, free of charge, if the insurer rejects the grievance, replies unsatisfactorily or does not reply within 30 days. The complaint must generally be made within one year, for amounts up to ₹50 lakh, and not while the same matter is before a court, consumer commission or arbitrator (Insurance Ombudsman Rules, 2017, as amended).</li>
      </ol>
      <p className="rounded-2xl bg-white p-5 text-xs leading-5">This guide is general information, not medical, legal or insurance advice. Rules change, so check the current official text before relying on a deadline.</p>
      <ReviewCta />
    </InfoPage>
  );
}
