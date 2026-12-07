"use client";

import { ChevronRight, FileText } from "lucide-react";
import { useId, useRef, useState } from "react";
import { OUTCOME_BY_KEY, type OutcomeKey } from "./outcomes";

type SampleFinding = {
  id: string;
  charge: string;
  billed: string;
  outcome: OutcomeKey;
  evidence: string;
  explanation: string;
  billLine: string;
  documents: string[];
  reference: string;
  match: string;
  nextStep: string;
};

/** Fictional findings for the landing-page demonstration. */
const FINDINGS: SampleFinding[] = [
  {
    id: "cbc",
    charge: "Duplicate investigation: CBC on 14 March",
    billed: "₹1,300",
    outcome: "confirmed",
    evidence: "Contradictory",
    explanation: "Billed twice on the same date; one order and one report on record.",
    billLine: "Line 17 · Investigations · Complete blood count × 2 · ₹650 each",
    documents: ["Lab report LR-2231", "Investigation order sheet"],
    reference: "Lab report p. 1 · Order sheet p. 3",
    match: "Both records show a single CBC sample collected at 07:40 on 14 March. No second order, sample or report was found. An analyst confirmed the mismatch.",
    nextStep: "Ask the billing desk to explain or remove the second CBC charge (₹650). A draft clarification letter is ready for your review.",
  },
  {
    id: "ceftriaxone",
    charge: "Medicine quantity: Inj. Ceftriaxone 1 g",
    billed: "₹4,800",
    outcome: "potential",
    evidence: "Partial",
    explanation: "10 vials billed; 8 doses recorded as given. Needs reconciliation.",
    billLine: "Line 26 · Pharmacy · Inj. Ceftriaxone 1 g × 10 · ₹480 each",
    documents: ["Prescription", "Medication administration chart", "Pharmacy issue slip"],
    reference: "Prescription p. 2 · Medication chart p. 4–6",
    match: "The prescription supports the medicine. The chart records 8 administered doses against 10 vials issued. The difference may be explained by wastage or returns that are not in the documents provided.",
    nextStep: "Request the pharmacy return record for the 2 unaccounted vials before raising this as a dispute.",
  },
  {
    id: "consumables",
    charge: "Package overlap: surgical consumables kit",
    billed: "₹6,200",
    outcome: "potential",
    evidence: "Related",
    explanation: "May overlap with consumables included in the signed package estimate.",
    billLine: "Line 31 · Consumables · Surgical consumables kit × 1 · ₹6,200",
    documents: ["Signed package estimate", "OT notes"],
    reference: "Package estimate p. 1, clause 4 · OT notes p. 2",
    match: "The package estimate lists “standard surgical consumables” as included but does not itemise them. Whether this kit is inside or outside the package needs the hospital's clarification.",
    nextStep: "Ask the hospital whether this kit falls within the agreed package and request an itemised list.",
  },
  {
    id: "physio",
    charge: "Physiotherapy sessions × 4",
    billed: "₹2,400",
    outcome: "insufficient",
    evidence: "Missing",
    explanation: "No therapy notes were provided, so the sessions can't be checked yet.",
    billLine: "Line 38 · Procedures · Physiotherapy session × 4 · ₹600 each",
    documents: ["None provided yet"],
    reference: "Discharge summary mentions physiotherapy (p. 2), without dates",
    match: "Missing records do not mean the sessions did not happen. The discharge summary refers to physiotherapy, so the service is plausible but unverified.",
    nextStep: "Upload physiotherapy notes if you have them, or ask the hospital for the session record.",
  },
  {
    id: "room",
    charge: "Room rent: twin sharing, 3 days",
    billed: "₹13,500",
    outcome: "verified",
    evidence: "Supporting",
    explanation: "Admission and discharge dates and the tariff match the signed estimate.",
    billLine: "Line 2 · Accommodation · Twin sharing × 3 days · ₹4,500 per day",
    documents: ["Discharge summary", "Signed package estimate"],
    reference: "Discharge summary p. 1 · Package estimate p. 1",
    match: "Admitted 13 March, discharged 16 March (3 days). The daily rate matches the room category and tariff in the signed estimate.",
    nextStep: "No action needed for this item.",
  },
];

export function SampleFindings() {
  const [selectedId, setSelectedId] = useState(FINDINGS[0].id);
  const panelId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const select = (id: string) => {
    setSelectedId(id);
    // Below the side-by-side breakpoint the details panel sits under the list, so bring it into view.
    if (window.matchMedia("(max-width: 1279px)").matches) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      panelRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    }
  };
  const selected = FINDINGS.find((finding) => finding.id === selectedId) ?? FINDINGS[0];
  const outcome = OUTCOME_BY_KEY[selected.outcome];

  return (
    <div className="grid xl:grid-cols-[1.35fr_1fr]">
      <div className="border-b border-forest/10 xl:border-b-0 xl:border-r">
        <div className="hidden grid-cols-[1.6fr_.7fr_1fr_.8fr] gap-4 border-b border-forest/10 px-7 py-3 text-[11px] font-bold uppercase tracking-[0.12em] text-ink-muted md:grid" aria-hidden="true">
          <span>Charge description</span>
          <span className="text-right">Billed</span>
          <span>Audit outcome</span>
          <span>Evidence</span>
        </div>
        <ul aria-label="Sample findings" className="divide-y divide-forest/10">
          {FINDINGS.map((finding) => {
            const active = finding.id === selected.id;
            const findingOutcome = OUTCOME_BY_KEY[finding.outcome];
            return (
              <li key={finding.id}>
                <button
                  type="button"
                  aria-pressed={active}
                  aria-controls={panelId}
                  onClick={() => select(finding.id)}
                  className={`relative grid w-full gap-x-4 gap-y-2 px-5 py-4 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-forest sm:px-7 md:grid-cols-[1.6fr_.7fr_1fr_.8fr] md:items-center ${active ? "bg-white" : "hover:bg-white/60"}`}
                >
                  {active ? <span className="absolute inset-y-0 left-0 w-1 bg-forest" aria-hidden="true" /> : null}
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-ink">{finding.charge}</span>
                    <span className="mt-0.5 block text-xs leading-5 text-ink-muted">{finding.explanation}</span>
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-ink md:text-right">
                    <span className="text-ink-muted md:hidden">Billed </span>
                    {finding.billed}
                  </span>
                  <span>
                    <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${findingOutcome.chip}`}>{findingOutcome.label}</span>
                  </span>
                  <span className="flex items-center justify-between gap-2 text-xs text-ink-muted">
                    <span><span className="md:hidden">Evidence: </span>{finding.evidence}</span>
                    <ChevronRight size={16} className={active ? "text-forest" : "text-forest/30"} aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      <section ref={panelRef} id={panelId} aria-live="polite" aria-label="Evidence details" className="bg-white px-5 py-6 sm:px-7 sm:py-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">Evidence details</p>
        <h3 className="mt-2 text-lg font-bold text-ink">{selected.charge}</h3>
        <span className={`mt-3 inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${outcome.chip}`}>{outcome.label}</span>
        <p className="mt-2 text-xs leading-5 text-ink-muted">{outcome.description}</p>

        <dl className="mt-6 space-y-5 text-sm">
          <Detail term="Relevant bill line">{selected.billLine}</Detail>
          <Detail term="Supporting documents">
            <ul className="flex flex-wrap gap-1.5">
              {selected.documents.map((doc) => (
                <li key={doc} className="inline-flex items-center gap-1.5 rounded-lg bg-ivory px-2.5 py-1.5 text-xs text-ink">
                  <FileText size={13} className="text-forest/70" aria-hidden="true" />
                  {doc}
                </li>
              ))}
            </ul>
          </Detail>
          <Detail term="Page or record reference">{selected.reference}</Detail>
          <Detail term="Match explanation">{selected.match}</Detail>
        </dl>
        <div className="mt-6 rounded-2xl bg-sage-soft p-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-forest">Recommended next step</p>
          <p className="mt-1.5 text-sm leading-6 text-ink">{selected.nextStep}</p>
        </div>
      </section>
    </div>
  );
}

function Detail({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold text-ink-muted">{term}</dt>
      <dd className="mt-1 leading-6 text-ink">{children}</dd>
    </div>
  );
}
