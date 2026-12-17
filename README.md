# Daavios — MVP (Next.js + Express + MongoDB)

This repository contains the Daavios MVP: the Next.js app (patient + internal staff areas) and an Express/MongoDB API that runs the same workflow engine on the server. It can run in two modes (below). It is an MVP: read “Known MVP limits” before using real patient data.

## What is functional today

The patient and internal interfaces exercise case intake, mock extraction confirmation, evidence review, analyst decisions, quality review, report approval, patient next actions, and draft-letter approval. The audit rules engine is deliberately conservative and has automated tests around evidence linkage, arithmetic checks, duplicate candidates, documentation gaps, medicine-event reconciliation, reference applicability and bill versions.

**Important boundary:** with `EXTRACTION_MODE=demo` (the default) accepting a case generates clearly labelled synthetic bill lines based on the declared bill total. Those rows are fixtures for exercising the workflow, not evidence read from the uploaded bill. Set `EXTRACTION_MODE=ai` (Gemini reads the itemized bill) or `EXTRACTION_MODE=manual` (an analyst types the lines on the intake page) for real cases; either way the patient confirms every line before any check runs. With `ai`, once the patient confirms the lines, the other uploaded records (lab and radiology reports, prescriptions, discharge summaries, pharmacy and OT records) are also read and matched to bill lines as reviewable evidence links (confidence ≥ 0.85 accepted, 0.5–0.85 left pending for an analyst); staff can re-run it with `POST /cases/:id/read-evidence`. The prompts handle Indian bill conventions (department headers, GST/MRP/batch columns, advances, lakh/crore grouping, Hindi text, phone photos).

### PRD MVP features added (Dec 2026)

| Feature | PRD | Needs configuration |
|---|---|---|
| Accounts by email + password, and “Continue with Google” (patients are created on first Google sign-in; staff accounts are linked by email) | FR-001 | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL` |
| Caregiver access to one case, with relationship, attestation and expiry | FR-004 | — |
| Automated bill-line extraction (Gemini) or analyst entry, source page kept | FR-007 | `EXTRACTION_MODE=ai`, `GEMINI_API_KEY`, `GEMINI_MODEL` |
| Downloadable report and evidence pack (ZIP with checksums) | FR-018 | — |
| Policy terms with page/clause, claim decision reason | FR-020, FR-022 | — |
| Insurer grievance letter | FR-023 | — |
| Complaint route and deadlines (insurer → Bima Bharosa → Ombudsman), admin-editable rules with sources | FR-024, FR-025 | Check each rule's value against its source |
| Account-level language and notification preferences | FR-035, FR-036 | Messages are sent only once providers are connected |
| Document view/download and evidence-pack access log | FR-037 | — |
| Expire approved rate/package rules | FR-038 | — |
| Tamper-evident (hash-chained) audit log, integrity check, CSV export | FR-039 | — |
| Patient feedback with staff response queue | FR-040 | — |
| Uploaded files encrypted at rest (AES-256-GCM) | §10 | `FILE_ENCRYPTION_KEY` (64 hex chars) |
| Real account list for staff (masked numbers) | — | — |

### PRD completion (Dec 2026, branch `prd-completion`)

| Feature | PRD | Needs configuration |
|---|---|---|
| NPPA ceiling-price check on exact formulation; CGHS / state-scheme rates only for verified members at empanelled hospitals; PM-JAY cashless note | FR-014, FR-015 | Import the official lists as CSV (Admin → Reference data) and have a second person approve them. Demo datasets are fictional. |
| Governed reference datasets: source, validity, applicability, maker–checker approval, retirement | FR-038, §8.3 | — |
| Finding classes with allowed wording and a next step on every finding | FR-017 | — |
| Document type check with patient confirmation | FR-006 | Gemini (falls back to the file name) |
| Policy, settlement and rejection letters read into terms with page and exact quote | FR-020, FR-022 | Gemini |
| Background document jobs with retries + daily cron | NFR-04–06 | `CRON_SECRET` |
| Scheme/assistance screening, hardship letter, payment-plan calculator (provider confirmation required), call scripts | FR-028, FR-030–032, Journey E | Check each scheme entry (Admin → Governance) |
| Assisted negotiation with signed, expiring authorization | FR-029 | `NEXT_PUBLIC_FEATURE_ASSISTED_NEGOTIATION=true` (pilot) |
| “Ask the insurer to explain each deduction” letter | Journey B | — |
| Urgent safety concern report | §10.3 | — |
| Email case updates and deadline / instalment reminders (no medical details in messages) | FR-025, FR-035 | `RESEND_API_KEY`, `EMAIL_FROM`, `CRON_SECRET` |
| Staff authenticator-app sign-in | Security | `STAFF_MFA_REQUIRED=true` |
| Staff roles (admin, analyst, insurance specialist, case manager, compliance) and case assignment | §5.2 | Set roles on Admin → Users |
| State legal-routes matrix, shown to patients only after counsel approval | §2.2, §10.4 | Counsel review per state |
| Service status banner | Ops | — |
| Upload safety scan (scripts, auto-run actions, embedded files, encryption, polyglots) + optional external scanner | NFR-01 | `MALWARE_SCAN_URL` (optional) |
| Case and account deletion, retention schedule, legal hold, tombstones | Privacy | — |
| Paid expert review via Razorpay (free when not configured) | Pricing | `RAZORPAY_*`, `EXPERT_REVIEW_FEE_INR` |
| Extraction evaluation set and scorer; KPI metrics page | Success metrics | `npm run eval:extraction` (uses Gemini) |
| Blog: admin-only management (rich text, images, drafts, scheduling, preview) and a public, SEO-friendly blog | — | Create an admin with `npm run seed -- --admin` |
| Installable app (PWA): home-screen / desktop install, offline notice; no patient data cached on the device | — | — |
| Accessibility lint (jsx-a11y), caption track, Dependabot, `npm audit` in CI | NFR, Security | — |

Operations: [configuration](docs/operations/configuration.md) · [backup and restore](docs/operations/backup-restore.md) · [incident response](docs/operations/incident-response.md) · [processors](docs/operations/processor-inventory.md) · [retention](docs/operations/retention-schedule.md) · [reviewer SOP](docs/operations/reviewer-sop.md) · [pen-test plan](docs/operations/pentest-plan.md) · [accessibility](docs/operations/accessibility.md) · [search and AI answers](docs/operations/search.md)

## Website content management

The Admin Department edits the public website at `/admin/site`: page text, pictures and video links, contact details and the announcement bar, services and pricing, team, journey, achievements, clients and partners, testimonials, FAQs, job openings, blog posts, and the enquiry and job application inboxes. Saved page text goes live immediately; list entries can be kept as drafts.

| Website role | Can manage |
|---|---|
| Super admin | Everything, including who has access (Admin access) |
| Content editor | Pages, lists, blog and media |
| Careers manager | Job openings and applications |
| Enquiry support | Enquiries |

Create the first super admin with `npm run seed -- --admin` (below), then add the others from Admin access. Default wording lives in `src/lib/cms/` and is shown until someone saves their own.

## Two modes

| | `NEXT_PUBLIC_DATA_ADAPTER=mock` (default) | `NEXT_PUBLIC_DATA_ADAPTER=api` |
|---|---|---|
| Needs a backend | no | yes (Express + MongoDB) |
| Sign-in | one-click demo roles | real accounts (email + password or Google, httpOnly cookie) |
| Data | localStorage in the browser | MongoDB; each patient only receives their own cases |
| Rules (who may do what, report gates, ownership) | enforced in the browser (demo only) | enforced on the server |
| Uploaded files | metadata only | stored (max 4 MB each), viewable/downloadable by the owner and staff |

The workflow itself is unchanged between modes: the server runs the very same engine (`src/lib/engine/store-core.ts`) that the demo runs in the browser.

## Run the full app locally

Requirements: Node.js 22+, npm, MongoDB (Docker: `docker compose up -d mongodb`).

```bash
npm ci && npm ci --prefix backend

# backend/.env  (copy backend/.env.example)  — set SEED_DEMO_DATA=true to get demo cases + accounts
npm run seed                                  # optional: demo cases/accounts (password Demo@12345)
npm run dev:api                               # API on http://localhost:4000

# .env.local
#   NEXT_PUBLIC_DATA_ADAPTER=api
#   API_PROXY_TARGET=http://localhost:4000
#   NEXT_PUBLIC_SHOW_DEMO_LOGINS=true          # optional one-click demo sign-in buttons
npm run dev                                   # app on http://localhost:3000
```

Create the first internal (staff) account — staff cannot self-register:

```bash
STAFF_NAME="Your Name" STAFF_EMAIL=you@example.org STAFF_PASSWORD='at-least-12-characters' npm run seed --prefix backend -- --staff
ADMIN_NAME="Your Name" ADMIN_EMAIL=editor@example.org ADMIN_PASSWORD='at-least-12-characters' npm run seed -- --admin   # blog administrator
```

Demo accounts (only when seeded): patient `9876543210`, staff `9000000001` and `9000000002`, password `Demo@12345`.

## Deploy to Vercel (one project)

The Next.js app and the API deploy together: `api/index.ts` is the Express function and `vercel.json` routes `/api/v1/*` to it, so browser and API share one origin (no CORS, cookie just works).

1. Create a MongoDB Atlas cluster (free tier is fine) and a database user. Allow Vercel's IPs (Atlas → Network Access → `0.0.0.0/0` for an MVP, tighten later).
2. Push this repo to GitHub and import it in Vercel (framework: Next.js; the included `vercel.json` already sets the install command that also installs `backend/`).
3. Set environment variables (Production):
   - `NEXT_PUBLIC_DATA_ADAPTER=api`
   - `STORE=mongo`, `MONGODB_URI=<your Atlas URI>`
   - `JWT_SECRET=<openssl rand -hex 32>`
   - `MAX_UPLOAD_MB=4` (Vercel request bodies are limited to ~4.5 MB)
   - recommended: `FILE_ENCRYPTION_KEY=<openssl rand -hex 32>` (keep a safe copy: files cannot be read without it)
   - optional: `EXTRACTION_MODE=ai|manual`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS` (comma-separated models tried in order when the main one is busy, rate-limited or retired; default `gemini-3.6-flash,gemini-3.7-flash,gemini-3.5-flash,gemini-3.1-flash-lite`, `none` to turn off); `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_URL=https://<your-app>.vercel.app` (in Google Cloud Console, add `https://<your-app>.vercel.app/api/v1/auth/google/callback` as an authorised redirect URI)
   - optional for a demo site: `SEED_DEMO_DATA=true` and `NEXT_PUBLIC_SHOW_DEMO_LOGINS=true` (**never** with real patient data)
4. Deploy. Then create your first staff account by running the `--staff` seed command above (`STAFF_NAME`, `STAFF_EMAIL`, `STAFF_PASSWORD`) locally with `MONGODB_URI` pointing at the same Atlas database.
5. Check `https://<your-app>.vercel.app/api/v1/health/live` and `/api/v1/health`.

## Known MVP limits (please read)

- **Extraction is simulated unless configured.** `EXTRACTION_MODE=ai` needs a Gemini key and model; `manual` needs an analyst to type the lines.
- **Sign-in is email + password or Google.** Accounts lock for 15 minutes after 5 wrong passwords. Password reset works by email when Resend is configured. Staff can be required to use an authenticator app (`STAFF_MFA_REQUIRED=true`). There is no sign-in by mobile number.
- **Accounts created with a mobile number before Dec 2026 have no email** and cannot sign in; the people can sign up again with email or Google.
- **State is one MongoDB document** with optimistic concurrency (fine for an MVP; split per-collection before heavy multi-analyst use). Uploaded files are stored in MongoDB (4 MB cap), not object storage.
- **Upload scanning** is built-in structural checks plus an optional external scanner; there are no SMS or WhatsApp messages (email only).
- The Mongo store and the Vercel deployment could not be exercised in the build sandbox (no MongoDB/Vercel there); everything else is covered by the automated tests, which run the same code on an in-memory store. Run the smoke checklist in `backend/README.md` once against your Atlas database.

## Demo-only frontend setup (no backend)

```bash
npm ci
cp .env.example .env.local
npm run dev
```

This is the original browser-only demo (`NEXT_PUBLIC_DATA_ADAPTER=mock`).

## Backend M0 setup

Requirements: Node.js 22+, npm, and MongoDB (local or Atlas).

Start a local MongoDB container:

```bash
docker compose up -d mongodb
```

Then start the API:

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:4000`. Test its process and database readiness:

```bash
curl http://localhost:4000/api/v1/health/live
curl http://localhost:4000/api/v1/health
```

In the frontend `.env.local`, add:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_DATA_ADAPTER=mock
```

Restart Next.js. The internal dashboard shows a development-only API/MongoDB connectivity panel. It explicitly reports that application records still use the mock adapter; it does not imply that user data is being persisted in MongoDB.

## Current backend scope

M0 provides the Express 5 application shell, environment validation, MongoDB connection lifecycle, CORS/security headers, request IDs, normalized error envelopes, liveness/readiness endpoints, graceful shutdown and a server-only Gemini client boundary. No auth, case, document upload, OCR, audit, or report endpoints have been implemented yet. The database currently stores no application records.

Gemini API credentials belong only in `backend/.env` or a production secret manager. Never place them in `NEXT_PUBLIC_*` variables. AI extraction/interpretation is planned as an assistive stage; deterministic calculations and applicability rules remain backend-owned and must not be delegated to an LLM.

## Checks

Frontend unit tests:

```bash
npm test
```

Backend M0 pure-function test:

```bash
cd backend
npm test
```

Type-check/build after dependencies are installed:

```bash
cd backend
npm run typecheck
npm run build
```

The original frontend tests rely on the React runtime as well as Node's native TypeScript stripping. A complete frontend install is required before running the whole test suite.


## Accounts, email and language

- **Email (Resend).** Set `RESEND_API_KEY`, `EMAIL_FROM` (an address on a domain you have verified in Resend) and `APP_URL`. Sign-up then sends a verification link (24 h) and "forgot password" sends a reset link (1 h, single use). Without these the app still works, but email accounts cannot be verified or reset.
- **One account per email.** Emails are matched case-insensitively with Gmail dot/plus/googlemail folding, backed by a unique database index. Signing in with Google using an email that already has an account links to it instead of creating another.
- **Google sign-ups** are asked to set a password so they can also sign in with email and password.
- **First sign-in** asks for a preferred language (English or हिन्दी); it can be changed any time under Profile → Settings. The Hindi interface translates the whole app at runtime from a phrase book in `src/lib/i18n/`; text without a translation stays in English.
- **Privacy policy** lives at `/privacy`; set `NEXT_PUBLIC_PRIVACY_EMAIL` to the contact address you want shown. Review it with a lawyer before launch.
- Set `FILE_ENCRYPTION_KEY` in production, otherwise uploads are not encrypted at rest.
