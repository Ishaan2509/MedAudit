# MedAudit API — M0 Foundation

This directory contains the Express API foundation. It is intentionally not the complete backend yet: case/auth/document endpoints and their persistence models are added in later milestones against the TDD contracts.

## Requirements

- Node.js 22 or later
- MongoDB 7/8 locally, or a MongoDB Atlas URI
- npm

Node 22 is required by the selected current Google Gen AI SDK. The Gemini client is server-only and lazy; health checks do not require a Gemini key.

## Run locally

```bash
cp .env.example .env
npm install
npm run dev
```

Start MongoDB first. The default URI expects a local MongoDB service at `mongodb://127.0.0.1:27017/medaudit`. The API fails fast at startup when it cannot establish the database connection; it does not silently run with an unavailable database.

Check the API:

```bash
curl http://localhost:4000/api/v1/health/live
curl http://localhost:4000/api/v1/health
```

`/live` verifies that the process responds. `/` under `/api/v1/health` is a readiness check and returns the standard `{ "data": ... }` envelope only when MongoDB is connected.

## Frontend connection check

In the frontend `.env.local`, set:

```env
NEXT_PUBLIC_API_BASE_URL=http://localhost:4000
NEXT_PUBLIC_DATA_ADAPTER=mock
```

Restart Next.js, then open the internal dashboard. In development it shows whether the browser can reach the API and whether MongoDB is ready. This is only a connectivity check: application data continues to use the mock adapter until the API-backed repository and matching business endpoints are implemented.

## Gemini

Set `GEMINI_API_KEY` only in this backend `.env` or a production secret manager. Do not add it to a `NEXT_PUBLIC_*` variable. `GEMINI_MODEL` must be explicitly selected before AI document processing is enabled; model outputs will be treated as proposed extraction/interpretation, not as the deterministic audit result.

## Current routes

- `GET /` — service identity
- `GET /api/v1/health/live` — liveness
- `GET /api/v1/health` — MongoDB readiness

No patient records, files or audit results are accepted or stored by M0.


## API (v1)

Auth: `GET /auth/options`, `POST /auth/register` (patients only; name, email, password), `POST /auth/login` (email, password), `GET /auth/google` → Google → `GET /auth/google/callback` (OIDC code flow with PKCE and signed state; creates a patient on first sign-in, links an existing account with the same verified email), `POST /auth/logout`, `GET /auth/me`, `PUT /auth/me/preferences`. Cases: `POST /cases/:id/caregivers` (owner only; the other person is found by email), `POST /cases/:id/extract` (staff), `GET /cases/:id/evidence-pack` (ZIP, once the report is published). Staff: `GET /admin/users`, `GET /admin/audit-log/verify`. Data: `GET /state` (a role-filtered view), `POST /actions/:name` with `{ "args": [...] }` — the registry in `src/lib/actions-meta.ts` says which role may call each action and how case ownership is checked; identity fields (`actor`, `reviewer`, `ownerId`) are always overwritten with the signed-in user. Files: `PUT /documents/:id/file` (raw bytes; PDF/JPG/PNG, signature-checked, ≤ `MAX_UPLOAD_MB`), `GET /documents/:id/file`.

## Smoke checklist against a real MongoDB (not covered in the sandbox)

1. `STORE=mongo MONGODB_URI=… SEED_DEMO_DATA=true npm run seed`
2. `npm run dev`; sign in as `9000000001` / `Demo@12345` via `POST /api/v1/auth/login`; `GET /api/v1/state` returns the demo cases.
3. Run the same checks as `test/api.test.mjs` against the live API (the test file uses the memory store; the `StateStore` interface is identical).

Tests: `npm test` (in-memory store).
