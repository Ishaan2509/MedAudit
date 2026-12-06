# MedAudit — MVP (Next.js + Express + MongoDB)

This repository contains the MedAudit MVP: the Next.js app (patient + internal staff areas) and an Express/MongoDB API that runs the same workflow engine on the server. It can run in two modes (below). It is an MVP: read “Known MVP limits” before using real patient data.

## What is functional today

The patient and internal interfaces exercise case intake, mock extraction confirmation, evidence review, analyst decisions, quality review, report approval, patient next actions, and draft-letter approval. The audit rules engine is deliberately conservative and has automated tests around evidence linkage, arithmetic checks, duplicate candidates, documentation gaps, medicine-event reconciliation, reference applicability and bill versions.

**Important boundary:** accepting a case generates clearly labelled synthetic bill lines based on the declared bill total. Those rows are fixtures for exercising the workflow, not evidence read from the uploaded bill, and the audit results on them are not real findings. Automated extraction (Gemini) is not wired in yet.

## Two modes

| | `NEXT_PUBLIC_DATA_ADAPTER=mock` (default) | `NEXT_PUBLIC_DATA_ADAPTER=api` |
|---|---|---|
| Needs a backend | no | yes (Express + MongoDB) |
| Sign-in | one-click demo roles | real accounts (mobile + password, httpOnly cookie) |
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
STAFF_NAME="Your Name" STAFF_MOBILE=9876500000 STAFF_PASSWORD='at-least-12-characters' npm run seed --prefix backend -- --staff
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
   - optional for a demo site: `SEED_DEMO_DATA=true` and `NEXT_PUBLIC_SHOW_DEMO_LOGINS=true` (**never** with real patient data)
4. Deploy. Then create your first staff account by running the `--staff` seed command above locally with `MONGODB_URI` pointing at the same Atlas database.
5. Check `https://<your-app>.vercel.app/api/v1/health/live` and `/api/v1/health`.

## Known MVP limits (please read)

- **Extraction is simulated.** Real OCR/LLM extraction (Gemini) is not connected; case lines are synthetic fixtures labelled as such.
- **Sign-in is mobile + password.** The PRD’s OTP/MFA is not implemented. Accounts lock for 15 minutes after 5 failures; there is no password reset yet.
- **State is one MongoDB document** with optimistic concurrency (fine for an MVP; split per-collection before heavy multi-analyst use). Uploaded files are stored in MongoDB (4 MB cap), not object storage.
- **No malware scanning, encryption-at-rest beyond what Atlas provides, or audit-log export** — required before real PHI per PRD §10.
- The Mongo store and the Vercel deployment could not be exercised in the build sandbox (no MongoDB/Vercel there); everything else is covered by the automated tests, which run the same code on an in-memory store. Run the smoke checklist in `backend/README.md` once against your Atlas database.
- Admin pages for users and audit logs are still static mock tables.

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
