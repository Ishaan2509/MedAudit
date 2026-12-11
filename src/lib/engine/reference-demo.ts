// Demo-only reference datasets. Every value here is FICTIONAL and exists to exercise the workflow in the browser demo
// and in a database seeded with SEED_DEMO_DATA=true. Real deployments import the official lists (NPPA, CGHS, PM-JAY,
// state schemes) through Reference data → Import, and a second reviewer approves them before any audit uses them.
import type { ReferenceDataset } from "./prd-types.ts";
import type { ReferenceEntry } from "./reference-lookup.ts";

const governance = { draftedBy: "Demo data", draftedAt: "01 Dec 2026, 09:00", reviewedBy: "Demo reviewer", reviewedAt: "01 Dec 2026, 10:00", reviewNote: "Fictional demo values. Never use with real patients." };

export const DEMO_REFERENCE_DATASETS: ReferenceDataset[] = [
  {
    id: "REF-DEMO-NPPA", kind: "nppa-ceiling", name: "DEMO — sample medicine ceiling prices (fictional, not NPPA data)",
    owner: "MedAudit demo", sourceUrl: undefined, sourceDocumentRef: "Demo fixture", verifiedOn: "2026-12-01",
    states: ["All India"], conditions: "Scheduled formulations only. Compare the exact ingredient, strength, dosage form and pack; the ceiling price excludes GST.",
    effectiveFrom: "2026-01-01", version: "demo-1", status: "approved", ...governance, nextReviewDate: "2027-06-01",
    entryCount: 4, entriesRevision: 1, changeLog: [{ at: "01 Dec 2026, 09:00", by: "Demo data", change: "Demo dataset created" }], demo: true,
  },
  {
    id: "REF-DEMO-CGHS", kind: "cghs-rate", name: "DEMO — sample CGHS-style rate schedule, Delhi (fictional)",
    owner: "MedAudit demo", sourceDocumentRef: "Demo fixture", verifiedOn: "2026-12-01",
    states: ["Delhi"], cities: ["New Delhi", "Delhi"], conditions: "Applies only to CGHS beneficiaries treated at a CGHS-empanelled hospital in this city. Not a price cap for private patients.",
    effectiveFrom: "2025-10-13", version: "demo-1", status: "approved", ...governance, nextReviewDate: "2027-06-01",
    entryCount: 3, entriesRevision: 1, changeLog: [{ at: "01 Dec 2026, 09:00", by: "Demo data", change: "Demo dataset created" }], demo: true,
  },
];

export const DEMO_REFERENCE_ENTRIES: Record<string, ReferenceEntry[]> = {
  "REF-DEMO-NPPA": [
    { datasetId: "REF-DEMO-NPPA", key: "paracetamol|500mg|tablet", name: "Paracetamol tablet 500 mg", unit: "per tablet", rate: 1.8, gstPercent: 12, medicine: { ingredient: "Paracetamol", strength: "500 mg", dosageForm: "Tablet" } },
    { datasetId: "REF-DEMO-NPPA", key: "ceftriaxone|1g|injection", name: "Ceftriaxone injection 1 g", unit: "per vial", rate: 42, gstPercent: 12, medicine: { ingredient: "Ceftriaxone", strength: "1 g", dosageForm: "Injection" } },
    { datasetId: "REF-DEMO-NPPA", key: "pantoprazole|40mg|injection", name: "Pantoprazole injection 40 mg", unit: "per vial", rate: 48, gstPercent: 12, medicine: { ingredient: "Pantoprazole", strength: "40 mg", dosageForm: "Injection" } },
    { datasetId: "REF-DEMO-NPPA", key: "ondansetron|4mg|tablet", name: "Ondansetron tablet 4 mg", unit: "per tablet", rate: 5.2, gstPercent: 12, medicine: { ingredient: "Ondansetron", strength: "4 mg", dosageForm: "Tablet" } },
  ],
  "REF-DEMO-CGHS": [
    { datasetId: "REF-DEMO-CGHS", key: "demo-cbc", code: "DEMO-CBC", name: "Complete blood count (demo)", unit: "per test", rate: 150, rates: { "NABH": 172, "non-NABH": 150 } },
    { datasetId: "REF-DEMO-CGHS", key: "demo-consult", code: "DEMO-CONSULT", name: "Specialist consultation, inpatient (demo)", unit: "per visit", rate: 350, rates: { "NABH": 402, "non-NABH": 350 } },
    { datasetId: "REF-DEMO-CGHS", key: "demo-ward", code: "DEMO-WARD", name: "General ward accommodation (demo)", unit: "per day", rate: 1500, rates: { "NABH": 1725, "non-NABH": 1500 } },
  ],
};
