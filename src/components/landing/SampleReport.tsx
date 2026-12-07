import { Container, DemoLabel, SectionHeading } from "./ui";
import { SampleFindings } from "./SampleFindings";

const OVERVIEW = [
  { label: "Hospital bill amount", value: "₹1,84,350", note: "42 line items" },
  { label: "Amount reviewed", value: "₹1,84,350", note: "All 42 items" },
  { label: "Verified legitimate", value: "38 items", note: "Supported by records" },
  { label: "Confirmed discrepancies", value: "1 item", note: "₹650 at issue" },
  { label: "Potential discrepancies", value: "2 items", note: "Need clarification" },
  { label: "Need more evidence", value: "1 item", note: "Records requested" },
];

export function SampleReport() {
  return (
    <section id="sample-report" aria-labelledby="sample-title" className="bg-white py-20 sm:py-24">
      <Container>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <SectionHeading
            id="sample-title"
            eyebrow="Sample audit report"
            title="See what a MedAudit report looks like."
            intro="Select a finding to see the bill line, the records it was checked against and the suggested next step."
          />
          <div className="reveal shrink-0">
            <DemoLabel>Fictional demonstration data, not a real patient</DemoLabel>
          </div>
        </div>

        <div className="reveal mt-12 overflow-hidden rounded-[28px] border border-forest/10 bg-ivory shadow-[0_30px_80px_-50px_rgba(22,78,64,0.5)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-forest/10 bg-white px-5 py-4 sm:px-7">
            <div>
              <p className="text-sm font-bold text-ink">Audit report · Case MA-DEMO-0001</p>
              <p className="text-xs text-ink-muted">Sample Multispeciality Hospital · Admission 13–16 March · Analyst reviewed</p>
            </div>
            <span className="rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-forest">Report ready</span>
          </div>

          <dl className="grid grid-cols-2 gap-px bg-forest/10 sm:grid-cols-3 lg:grid-cols-6">
            {OVERVIEW.map((item) => (
              <div key={item.label} className="bg-ivory px-5 py-5 sm:px-6">
                <dt className="text-xs font-medium text-ink-muted">{item.label}</dt>
                <dd className="mt-1.5 text-xl font-bold tabular-nums text-ink">{item.value}</dd>
                <dd className="mt-0.5 text-xs text-ink-muted">{item.note}</dd>
              </div>
            ))}
          </dl>

          <SampleFindings />
        </div>
      </Container>
    </section>
  );
}
