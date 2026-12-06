# Frontend fix log

Scope: frontend only (no backend). Run `npm test` — 92 tests (26 original + 66 adversarial/e2e).

## Engine (`src/lib/audit.ts`)
- Money compared in integer paise; ₹ tolerance is now `AUDIT_TOLERANCE_RUPEES` (0.5) and overridable per run (`toleranceRupees`).
- Interim bills can never produce a *Confirmed* discrepancy (downgraded to Potential, labelled provisional).
- New `auditBillTotal`: Σ line totals vs declared bill total (FR-011), stored on the case and shown in the UI.
- Accepted **contradictory** evidence now forces a Potential discrepancy.
- Duplicates: identical service/date/qty/amount with no identifiers is a candidate; one distinct sibling can no longer hide an unresolved one; un-coded lines are compared by description.
- Pricing: most-specific rule wins (code, then payer, then latest date) regardless of order; conflicting equal rules → Insufficient; unit of rate must match; hospital matched case/space-insensitively; non-ISO dates are reported, not silently skipped.
- Package: not-listed items are *ambiguous* (Insufficient), not Verified.
- Medicines: float-safe quantity sums; `per-package`/unknown basis no longer auto-passes.
- `upcoding` placeholder no longer blocks every coded line (reported as not assessed).
- Insurance: patient share = copay + deductible + non-payable; `patientPaid` is no longer double counted; deductible/patientPaid are now passed from the app.
- Patient-edited quantities give a *provisional* arithmetic result until an analyst validates them.
- Version diff detects changed quantity/rate/description; empty outcome list is no longer "Verified".

## Workflow / store (`src/lib/store.ts`, `mock.ts`)
- One gated state machine: "Report Ready", "Action Selected", "Awaiting External Response", "Resolved", "Closed" can only be reached via their own workflows; closed cases cannot be reopened; intake decisions only at intake.
- Edits (lines, evidence, corrections, reviews) are blocked outside the review phase; rule/policy approvals only invalidate *open* cases of the same hospital.
- Publication requires: expert-review consent, quality review, human review (never patient role) of the latest run, and no findings awaiting a decision. The snapshot stores the human decision (plus automated outcome) and is what the report page shows.
- Findings need a case, evidence and a valid amount; evidence-less findings cannot be approved.
- Letters must reference ≥1 finding or reviewed line; per-action letter text.
- Validation: shared upload rules (PDF/JPG/PNG ≤ 20 MB) on every entry point; ISO dates; no future dates; rate > 0; outcome amounts; idempotent evidence links and bill versions.
- Maker–checker and overlap checks on rate/package rules.
- Consent log (notice version, time, method) with grant/withdraw; new `saveInsuranceDetails`, `saveBillVersionLines`, `validateLineQuantity`.
- Storage failures no longer crash actions; "Sept" date truncation fixed; timestamps sort chronologically; paise are shown.

## UI
- Demo session + route guard + sign-out (see limitation below); actors come from the session, not hard-coded names.
- Store is hydrated before pages render (no "Case not found" flash, saved drafts load).
- Patients no longer see unreviewed automated outcomes; internal check names ("phantom billing") replaced with neutral labels.
- Analyst workbench can edit service date, code, unit, medicine basis, package, clinical-review flag, tax/discount; evidence type is picked from known policy types.
- New-audit form captures state, dates, payment status; double-submit guarded.
- Fake success toasts removed (downloads, uploads, profile); settings persist; dashboards use real data.

## Known limitations (need a backend / real services)
- Sign-in is still a **demo**: no OTP/MFA, and the route guard is client-side only. Real auth must be server-side.
- Extraction is still simulated; files are not stored; downloads/PDF export are not available.
- Hindi UI is not translated (preference is saved only).
- `next/font/google` needs network at build time.
- This code was verified with Node tests, esbuild parsing and a stubbed `tsc`; run `npm install && npm run build` and click through once on your machine.
