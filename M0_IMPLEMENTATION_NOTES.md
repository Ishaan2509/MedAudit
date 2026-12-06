# MedAudit frontend review and M0 implementation notes

## What the uploaded frontend already does

The frontend has a meaningful mock workflow: patient case submission; intake accept / request-more-information / reject decisions; extraction confirmation; line-level evidence linking; automated rule checks; analyst findings decisions; report quality review; report approval; patient-selected resolution steps; and draft-letter approval. The report publishing function has gates for analyst decisions, line-level reviews tied to the latest audit run, clinical review when a line requires it, expert-review consent, and completion of the quality checklist.

The audit engine's own tests cover conservative treatment of evidence gaps, source-linked arithmetic checks, potential rather than final duplicate conclusions, medicine prescription/issue/administration reconciliation, effective-dated reference rules, and bill-version differences.

## Important frontend limitations found

1. **No actual upload yet.** The new-case form reads the selected file's name, MIME type and size, then persists metadata only. File bytes are not transferred to any server or object store.
2. **No OCR yet.** Accepting a case calls `simulateDemoExtraction()`. It creates five synthetic bill lines by allocating the declared bill total across categories. The file is not parsed. The UI/README label this as demo extraction, and it must remain so until replaced.
3. **No production audit execution yet.** The demo audit rules run in the browser against mock state. Their current results cannot be represented as an independent audit of the original bill.
4. **No real authentication or authorization.** Login selects hard-coded demo users; session and role guards are browser-side only. They are not security boundaries.
5. **No API repository.** The existing typed `ApiClient` and repository interfaces are not wired into the page services. `src/lib/repositories/index.ts` exports only the mock adapter and explicitly rejects any non-mock `NEXT_PUBLIC_DATA_ADAPTER` value.
6. **No backend existed in the uploaded archive.** There were no Express routes, MongoDB models, server process, or server-side Gemini integration.

## M0 delivered in this revision

- Added an Express 5 + TypeScript API project under `backend/`.
- Added validated server-side environment configuration, MongoDB connection lifecycle, CORS allow-list, Helmet security headers, request IDs, JSON error envelopes and graceful shutdown.
- Added `GET /api/v1/health/live` and MongoDB readiness endpoint `GET /api/v1/health`.
- Added a server-only, lazy Gemini SDK client wrapper. It cannot be called without backend-only credentials and an explicitly selected model.
- Added MongoDB local-development Docker Compose configuration.
- Added a development-only frontend panel that calls the backend health endpoint and clearly states that the application data adapter is still mock-only.
- Added a CI workflow for frontend and backend checks.
- Updated setup documentation and environment templates.

## What is deliberately not claimed as complete

- The current frontend is **not yet switched to real API data**. The health panel is only a network/readiness check. `NEXT_PUBLIC_DATA_ADAPTER` must remain `mock` until the API repository and real endpoints exist.
- M1 authentication/OTP, consent persistence, real role-based resource authorization and case CRUD are not implemented yet.
- M2 secure document upload, malware scanning, object storage and immutable document versioning are not implemented yet.
- M3 Gemini document extraction, extraction confidence, page/region evidence and user correction persistence are not implemented yet.
- M4 backend deterministic audit calculations, finding persistence and versioned reference-rule application are not implemented yet.
- M5 immutable reports, letters, analyst workbench and operational controls are not implemented yet.

## Verification performed in this workspace

- Frontend audit engine tests: **10 passed**.
- Frontend API transport tests: **11 passed**.
- Backend health utility tests: **1 passed**.
- TypeScript/TSX syntax parsing: **11 files parsed with no syntax diagnostics**.

A full dependency install did not complete in this environment. As a result, the React-dependent workflow test suite, ESLint, complete TypeScript type-check, Next.js production build, backend dependency type-check and live Express/MongoDB smoke test could not be run here. Run the documented install and CI commands on a machine with npm registry access before treating this milestone as build-verified.

## Recommended next implementation milestone

M1 should replace the demo login flow with OTP request/verify APIs, secure server-managed sessions, consent and caregiver-grant persistence, and case CRUD with resource-level authorization. The frontend should then gain a real API repository using the TDD's `/api/v1` contract; do not flip the adapter flag until those routes and UI workflows are end-to-end tested.
