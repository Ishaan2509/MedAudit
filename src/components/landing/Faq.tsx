import { ChevronDown } from "lucide-react";
import { Container, SectionHeading } from "./ui";

/** Accordion built on native <details>/<summary>: keyboard and screen-reader support with no JavaScript. */
const FAQS: { q: string; a: React.ReactNode }[] = [
  {
    q: "What types of medical bills can I upload?",
    a: "Hospital bills from India: final and interim inpatient bills, outpatient and day-care bills, pharmacy invoices and diagnostic bills. Itemised bills give the most useful results. Upload clear PDF, JPG or PNG files.",
  },
  {
    q: "Does MedAudit guarantee that I will save money?",
    a: "No. Many bills turn out to be correct, and that is a useful answer too. When something does need clarification, the outcome depends on the hospital or insurer. MedAudit does not guarantee savings, refunds or any particular result.",
  },
  {
    q: "Does a flagged charge mean the hospital made a mistake?",
    a: "Not necessarily. A potential discrepancy is not a confirmed error. It means the documents do not fully line up yet, and there is often a reasonable explanation. MedAudit reports what the evidence shows and never accuses a hospital of wrongdoing.",
  },
  {
    q: "What documents should I provide?",
    a: "Start with the itemised hospital bill. Where you have them, add the discharge summary, prescriptions, investigation reports, pharmacy records, any signed package estimate, and your insurance policy and claim settlement letter. An invoice shows what was charged, not whether a service was ordered or given, so supporting records make the review much more useful.",
  },
  {
    q: "Is my medical information secure?",
    a: "Protecting your information is a core priority. Your cases are visible only to you and to authorised MedAudit staff, expert review is a separate consent you control, and nothing is shared externally without your approval. See the privacy section above for details.",
  },
  {
    q: "Can MedAudit help with insurance deductions?",
    a: "Yes. MedAudit helps you understand deductions and exclusions by comparing the claim decision with your policy documents, and helps you prepare clear questions for your insurer or TPA. A deduction is not assumed to be wrong; many follow policy terms.",
  },
  {
    q: "Does MedAudit automatically contact hospitals or insurers?",
    a: "No. MedAudit never contacts a hospital or insurer on its own and does not automatically submit disputes or grievances. It prepares draft letters and evidence summaries; you review them and decide whether and how to send them.",
  },
  {
    q: "How long does an audit take?",
    a: "It depends on the size of the bill, the number of documents and whether a finding needs expert review. Automated checks begin once your documents are processed; cases that need an analyst take longer. You can follow progress in your dashboard at every stage.",
  },
  {
    q: "What happens if supporting documents are missing?",
    a: "The affected items are marked as insufficient evidence, and MedAudit tells you which records would help. Missing evidence does not prove that a service was not provided. It only means the charge cannot be verified yet.",
  },
  {
    q: "Can I request a human review?",
    a: "Yes. Trained analysts review ambiguous or consequential findings, and you can ask for a human review of your case. A finding is only reported as a confirmed discrepancy after a reviewer has checked it.",
  },
];

export function Faq() {
  return (
    <section id="faqs" aria-labelledby="faq-title" className="py-20 sm:py-24">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            id="faq-title"
            eyebrow="Frequently asked questions"
            title="Honest answers, before you upload anything."
            intro="If your question is not answered here, sign in and ask from your case. We would rather explain than overpromise."
          />
        </div>
        <div className="divide-y divide-forest/10 rounded-3xl border border-forest/10 bg-white">
          {FAQS.map((item) => (
            <details key={item.q} className="group px-6 sm:px-7 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
                <h3 className="text-[15px] font-semibold sm:text-base">{item.q}</h3>
                <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-forest transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="pb-6 pr-6 text-[15px] leading-7 text-ink-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
