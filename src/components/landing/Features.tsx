import { Calculator, CheckCircle2, FileStack, Mail, ShieldCheck, Umbrella, UserCheck } from "lucide-react";
import { Container, SectionHeading } from "./ui";

const BILL_CHECKS = [
  "Arithmetic checks",
  "Quantity checks",
  "Duplicate charge detection",
  "Package overlap checks",
  "Potential unbundling or inappropriate billing indicators",
  "Pricing checks where applicable reference data exists",
];

const EVIDENCE_STATES = [
  { label: "Supporting", className: "bg-[#e3f2ea] text-[#1b6249]" },
  { label: "Contradictory", className: "bg-[#fbe7dc] text-[#8a3a17]" },
  { label: "Related", className: "bg-[#e6eef6] text-[#2d4f73]" },
  { label: "Missing", className: "bg-[#ecefed] text-[#46524d]" },
];

const REPORT_CONTENTS = [
  "Original billed amount",
  "Amount reviewed",
  "Verified legitimate items",
  "Confirmed discrepancies",
  "Potential discrepancies",
  "Items requiring additional evidence",
  "Supporting document references",
  "Explanations for flagged items",
];

export function Features() {
  return (
    <section id="features" aria-labelledby="features-title" className="py-20 sm:py-24">
      <Container>
        <SectionHeading
          id="features-title"
          eyebrow="Features and capabilities"
          title="A careful review of every charge, and the evidence behind it."
          intro="MedAudit combines rule-based checks, cross-document verification and human expertise, so every finding can be traced back to a source."
        />

        <div className="mt-14 grid gap-5 lg:grid-cols-6">
          {/* A. Bill analysis: wide panel with a checklist. */}
          <article className="reveal rounded-3xl border border-forest/10 bg-white p-7 sm:p-9 lg:col-span-4">
            <FeatureTitle icon={<Calculator size={20} />} kicker="A" title="Medical bill analysis" />
            <p className="mt-3 max-w-xl leading-7 text-ink-muted">
              Every line item is checked for the mechanical issues that are easy to miss in a long bill. Price comparisons are made only when a reference genuinely applies to your hospital, treatment, location and date.
            </p>
            <ul className="mt-7 grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {BILL_CHECKS.map((check) => (
                <li key={check} className="flex items-start gap-2.5 text-[15px] text-ink">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-teal" aria-hidden="true" />
                  {check}
                </li>
              ))}
            </ul>
          </article>

          {/* E. Expert review: tall dark panel with a reviewer note. */}
          <article className="reveal flex flex-col rounded-3xl bg-forest p-7 text-white sm:p-9 lg:col-span-2 lg:row-span-2">
            <FeatureTitle icon={<UserCheck size={20} />} kicker="E" title="Expert review" tone="light" />
            <p className="mt-3 leading-7 text-[#d5e4dc]">
              Trained analysts review ambiguous or consequential findings before they are reported as confirmed. AI assists; it does not make the final call.
            </p>
            <ul className="mt-6 space-y-2.5 text-[15px]">
              {["Expert assessment of evidence and outcomes", "Reviewer comments and recommendations", "Material findings approved before publication"].map((item) => (
                <li key={item} className="flex items-start gap-2.5">
                  <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[#9fd9bd]" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
            <figure className="mt-auto pt-8">
              <div className="rounded-2xl bg-white/10 p-4">
                <blockquote className="text-sm leading-6 text-white">
                  “Pharmacy issue slip shows 10 vials; medication chart records 8 doses. Request the return record before treating this as a discrepancy.”
                </blockquote>
                <figcaption className="mt-3 text-xs text-sage-soft">Example reviewer note · fictional</figcaption>
              </div>
            </figure>
          </article>

          {/* B. Cross-document verification: evidence diagram. */}
          <article className="reveal rounded-3xl border border-forest/10 bg-sage-soft p-7 sm:p-9 lg:col-span-4">
            <div className="grid gap-8 md:grid-cols-[1fr_1fr] md:items-center">
              <div>
                <FeatureTitle icon={<FileStack size={20} />} kicker="B" title="Cross-document verification" />
                <ul className="mt-4 space-y-2 text-[15px] leading-6 text-ink">
                  <li>Compare billed services with supporting records.</li>
                  <li>Match prescriptions with pharmacy records and administration evidence.</li>
                  <li>Compare investigations with orders and reports.</li>
                  <li>Preserve source document and page references.</li>
                </ul>
              </div>
              <div className="rounded-2xl bg-white p-5 shadow-[0_18px_40px_-28px_rgba(22,78,64,0.4)]">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Bill line</p>
                <p className="mt-1 text-sm font-semibold text-ink">Inj. Ceftriaxone 1 g × 10 · ₹4,800</p>
                <p className="mt-5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Evidence found</p>
                <ul className="mt-2 space-y-2 text-sm">
                  {[
                    ["Prescription, p. 2", 0],
                    ["Medication chart, p. 4–6", 1],
                    ["Pharmacy issue slip", 2],
                    ["Pharmacy return record", 3],
                  ].map(([doc, state]) => {
                    const evidence = EVIDENCE_STATES[state as number];
                    return (
                      <li key={doc as string} className="flex items-center justify-between gap-3">
                        <span className="text-ink">{doc}</span>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${evidence.className}`}>{evidence.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </article>

          {/* C. Insurance claim review: deduction breakdown. */}
          <article className="reveal rounded-3xl border border-forest/10 bg-white p-7 sm:p-9 lg:col-span-3">
            <FeatureTitle icon={<Umbrella size={20} />} kicker="C" title="Insurance claim review" />
            <p className="mt-3 leading-7 text-ink-muted">
              Understand deductions and exclusions, compare the claim with your policy wording, and see which adjustments need clarification. A deduction is not assumed to be wrong.
            </p>
            <dl className="mt-6 divide-y divide-forest/10 rounded-2xl bg-ivory px-4 text-sm">
              {[
                ["Claimed", "₹1,84,350", ""],
                ["Room-rent proportionate deduction", "− ₹9,100", "Check policy clause"],
                ["Non-payable consumables", "− ₹3,420", "Listed exclusion"],
                ["Payer responsibility", "₹1,71,830", ""],
              ].map(([label, value, note]) => (
                <div key={label} className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-ink-muted">
                    {label}
                    {note ? <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-forest">{note}</span> : null}
                  </dt>
                  <dd className="font-semibold tabular-nums text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-2 text-[11px] text-ink-muted">Illustrative figures · fictional</p>
          </article>

          {/* D. Evidence-backed reports. */}
          <article className="reveal rounded-3xl border border-forest/10 bg-white p-7 sm:p-9 lg:col-span-3">
            <FeatureTitle icon={<ShieldCheck size={20} />} kicker="D" title="Evidence-backed reports" />
            <p className="mt-3 leading-7 text-ink-muted">A clear report you can read, keep and share, with an explanation for every flagged item.</p>
            <ul className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {REPORT_CONTENTS.map((item) => (
                <li key={item} className="rounded-xl bg-ivory px-3 py-2.5 text-sm text-ink">{item}</li>
              ))}
            </ul>
          </article>

          {/* F. Guided next steps: letter draft. */}
          <article className="reveal rounded-3xl border border-forest/10 bg-white p-7 sm:p-9 lg:col-span-6">
            <div className="grid gap-8 lg:grid-cols-[1fr_1.15fr] lg:items-center">
              <div>
                <FeatureTitle icon={<Mail size={20} />} kicker="F" title="Guided next steps" />
                <p className="mt-3 leading-7 text-ink-muted">
                  Know exactly what to ask and what to attach. MedAudit prepares the material; you review it and decide whether, when and how to send it.
                </p>
                <ul className="mt-5 flex flex-wrap gap-2">
                  {["Clarification questions", "Draft letters", "Evidence summaries", "Escalation guidance", "Hospital & insurer communications"].map((item) => (
                    <li key={item} className="rounded-full border border-forest/15 px-3 py-1.5 text-sm text-forest">{item}</li>
                  ))}
                </ul>
              </div>
              <div className="relative rounded-2xl border border-forest/10 bg-ivory p-5 sm:p-6">
                <span className="absolute right-4 top-4 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-forest">Draft · you approve before sending</span>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Request for clarification</p>
                <div className="mt-3 space-y-2.5 text-sm leading-6 text-ink">
                  <p>To the Billing Department, Sample Multispeciality Hospital,</p>
                  <p>
                    I am writing about my final bill dated 16 March. Line 17 lists a complete blood count twice on 14 March. The lab report and order sheet I have show one test on that date. Could you please explain the second charge or correct the bill?
                  </p>
                  <p className="text-ink-muted">Attached: lab report LR-2231 (p. 1), investigation order sheet (p. 3)</p>
                </div>
              </div>
            </div>
          </article>
        </div>
      </Container>
    </section>
  );
}

function FeatureTitle({ icon, kicker, title, tone = "dark" }: { icon: React.ReactNode; kicker: string; title: string; tone?: "dark" | "light" }) {
  const light = tone === "light";
  return (
    <div className="flex items-center gap-3">
      <span className={`grid h-10 w-10 place-items-center rounded-xl ${light ? "bg-white/15 text-white" : "bg-forest text-white"}`} aria-hidden="true">{icon}</span>
      <h3 className={`text-xl font-bold ${light ? "text-white" : "text-ink"}`}>
        <span className="sr-only">{kicker}. </span>
        {title}
      </h3>
    </div>
  );
}
