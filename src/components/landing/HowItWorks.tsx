import { FileCheck2, ListChecks, ScanSearch, Upload } from "lucide-react";
import { Container, SectionHeading } from "./ui";
import { OUTCOMES } from "./outcomes";

const UPLOADS = ["Hospital bills", "Prescriptions", "Discharge summaries", "Investigation reports", "Pharmacy records", "Insurance policy & claim documents"];
const DELIVERABLES = ["An audit report", "Evidence references", "Items requiring clarification", "Suggested questions", "Draft clarification or dispute letters, where appropriate"];

export function HowItWorks() {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="bg-white py-20 sm:py-24">
      <Container>
        <SectionHeading
          id="how-title"
          eyebrow="How MedAudit works"
          title="From a stack of documents to a clear, evidence-backed answer."
          intro="Four steps, with you in control at each one. Nothing is shared with a hospital or insurer unless you choose to share it."
        />
        <ol className="relative mt-14 grid gap-10 lg:grid-cols-4 lg:gap-6">
          {/* Connector: vertical line on mobile, horizontal on desktop. */}
          <span aria-hidden="true" className="absolute bottom-6 left-[23px] top-6 w-px bg-forest/15 lg:left-6 lg:right-6 lg:top-[23px] lg:bottom-auto lg:h-px lg:w-auto" />
          <Step n={1} icon={<Upload size={20} />} title="Upload your documents">
            <p>Add your bill and whatever supporting records you have. More context means fewer open questions.</p>
            <ul className="mt-4 flex flex-wrap gap-1.5">
              {UPLOADS.map((item) => (
                <li key={item} className="rounded-full bg-ivory px-2.5 py-1 text-xs text-ink">{item}</li>
              ))}
            </ul>
          </Step>
          <Step n={2} icon={<ScanSearch size={20} />} title="We review the charges">
            <p>
              Each bill entry is read and checked: arithmetic, quantities, duplicates and package terms, then cross-checked against your supporting records and any pricing rules that genuinely apply to your hospital, treatment, location and date.
            </p>
          </Step>
          <Step n={3} icon={<ListChecks size={20} />} title="Review the findings">
            <p>Every line receives one of four audit outcomes, with the reasoning and sources behind it.</p>
            <ul className="mt-4 space-y-2">
              {OUTCOMES.map((outcome) => (
                <li key={outcome.key} className="flex items-center gap-2 text-sm text-ink">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${outcome.dot}`} aria-hidden="true" />
                  {outcome.label}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs leading-5">These are audit outcomes about the documents, not accusations of wrongdoing.</p>
          </Step>
          <Step n={4} icon={<FileCheck2 size={20} />} title="Get your next steps">
            <p>You receive:</p>
            <ul className="mt-3 space-y-1.5 text-sm text-ink">
              {DELIVERABLES.map((item) => (
                <li key={item} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </Step>
        </ol>
      </Container>
    </section>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="reveal relative grid grid-cols-[48px_1fr] gap-5 lg:block">
      <span className="relative z-10 grid h-12 w-12 place-items-center rounded-full bg-forest text-white ring-8 ring-white" aria-hidden="true">
        {icon}
      </span>
      <div className="lg:mt-6">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal">Step {n}</p>
        <h3 className="mt-1.5 text-lg font-bold text-ink">{title}</h3>
        <div className="mt-2 text-[15px] leading-7 text-ink-muted">{children}</div>
      </div>
    </li>
  );
}
