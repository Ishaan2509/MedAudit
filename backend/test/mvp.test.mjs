// PRD MVP features over the real API: email accounts, Google sign-in, caregiver access, automated extraction,
// encryption at rest, evidence pack, tamper-evident audit log, user list and saved preferences.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.APP_URL = "https://app.example.test";

// Stands in for Google: the authorization code names the profile Google would return for it.
const googleProfiles = new Map();
const exchanges = [];
const fakeGoogle = {
  authorizeUrl: ({ redirectUri, state, codeChallenge }) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ redirect_uri: redirectUri, state, code_challenge: codeChallenge })}`,
  async exchange(input) { exchanges.push(input); const profile = googleProfiles.get(input.code); if (!profile) throw new Error("invalid_grant"); return profile; },
};
let extractorCalls = 0;
let failNextExtraction = false;
const fakeExtractor = {
  model: "fake-model-1",
  async extract(files) {
    if (failNextExtraction) { failNextExtraction = false; throw new Error("every model was busy or failed (fake-model-1: 503 busy)"); }
    extractorCalls++;
    assert.ok(files[0].data.subarray(0, 5).toString() === "%PDF-", "extractor receives the decrypted original file");
    return {
      model: "fake-model-1",
      rows: [
        { description: "Room rent (general ward)", quantity: 3, unitRate: 2000, amount: 6000, page: 1, confidence: 0.97, category: "Room charges", documentId: files[0].documentId },
        { description: "CBC test", quantity: 1, unitRate: 450, amount: 450, page: 2, confidence: 0.95, category: "Laboratory tests", documentId: files[0].documentId },
        { description: "Pharmacy (blurred)", quantity: 1, unitRate: 5550, amount: 5550, page: 2, confidence: 0.6, category: "Medicines", documentId: files[0].documentId },
      ],
      header: { invoiceNumber: "INV-77", billTotal: 12000, pageCount: 2 },
      warnings: [],
    };
  },
};

const { buildServices, useServicesForTesting } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: true, google: fakeGoogle, extractor: fakeExtractor, extractionMode: "ai", fileKey: randomBytes(32) });
await services.runner.ensureInitialised();
await services.auth.ensureDemoUsers();
useServicesForTesting(services);
const { app } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

async function call(path, { method = "GET", body, cookie, raw } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, setCookie: res.headers.get("set-cookie"), res };
}
const cookieOf = (r) => r.setCookie.split(";")[0];
const act = (cookie, name, ...args) => call(`/actions/${name}`, { method: "POST", body: { args }, cookie });
const sessionCookie = (r) => r.setCookie.split(/,(?=\s*\w+=)/).map((part) => part.trim()).find((part) => part.startsWith("medaudit_session="))?.split(";")[0];
let people = 0;
async function signup(name) {
  const email = `person${++people}@example.com`;
  const r = await call("/auth/register", { method: "POST", body: { name, email, password: "long-enough-1" } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return Object.assign(cookieOf(r), { email });
}
// Returns a string cookie with the email attached, so tests can share the case with this person.
const emailOf = (cookie) => cookie.email;
let staffCount = 0;
async function staffLogin() {
  const email = `analyst${++staffCount}@medaudit.example`;
  await services.auth.createStaff({ name: `Analyst ${staffCount}`, email, password: "long-staff-password" });
  const r = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return cookieOf(r);
}
async function googleRoundTrip(profile, next) {
  const start = await fetch(`${base}/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`, { redirect: "manual" });
  assert.equal(start.status, 302);
  const to = new URL(start.headers.get("location"));
  assert.equal(to.origin, "https://accounts.google.com");
  assert.equal(to.searchParams.get("redirect_uri"), "https://app.example.test/api/v1/auth/google/callback");
  const stateCookie = start.headers.get("set-cookie").split(";")[0];
  const code = `code-${Math.random()}`;
  googleProfiles.set(code, profile);
  const back = await fetch(`${base}/auth/google/callback?${new URLSearchParams({ code, state: to.searchParams.get("state") })}`, { redirect: "manual", headers: { cookie: stateCookie } });
  return { status: back.status, location: back.headers.get("location"), setCookie: back.headers.get("set-cookie"), challenge: to.searchParams.get("code_challenge") };
}

test("email accounts: register, sign in (any letter case), wrong password, no phone numbers anywhere", async () => {
  const options = (await call("/auth/options")).json.data;
  assert.deepEqual(Object.keys(options).sort(), ["email", "expertReviewFee", "extractionMode", "google", "googleApp", "staffMfaRequired"]);
  assert.equal(options.google, true);
  assert.equal((await call("/auth/register", { method: "POST", body: { name: "Bad", email: "not-an-email", password: "long-enough-1" } })).status, 400);
  const first = await call("/auth/register", { method: "POST", body: { name: "Mail User", email: "Mail.User@Example.com", password: "long-enough-1" } });
  assert.equal(first.status, 201);
  assert.equal((await call("/auth/register", { method: "POST", body: { name: "Again", email: "mail.user@example.com", password: "long-enough-1" } })).status, 409);
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "MAIL.USER@example.com", password: "long-enough-1" } })).status, 200);
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "mail.user@example.com", password: "wrong-password" } })).status, 401);
  for (const path of ["/auth/otp/request", "/auth/otp/start", "/auth/otp/verify", "/auth/me/phone/start"]) assert.equal((await call(path, { method: "POST", body: {} })).status, 404, `${path} does not exist`);
  // The staff authenticator-app step needs a token from the password step.
  assert.equal((await call("/auth/mfa/verify", { method: "POST", body: {} })).status, 401);
});

test("Google sign-in: new patient account, PKCE and state checked, existing email linked, unverified email refused", async () => {
  const created = await googleRoundTrip({ sub: "g-1", email: "New.Google@gmail.com", emailVerified: true, name: "Google Person" }, "/cases");
  assert.equal(created.status, 302);
  // joined=google marks a brand-new account so the welcome page can count the sign-up in analytics.
  assert.equal(created.location, "https://app.example.test/welcome?next=%2Fcases&joined=google", "a new Google account first picks a language and a password");
  const cookie = sessionCookie(created);
  assert.ok(cookie, "a session cookie is set");
  assert.equal((await call("/auth/me", { cookie })).json.data.user.name, "Google Person");
  const used = exchanges.at(-1);
  assert.ok(used.codeVerifier.length >= 43 && used.redirectUri.endsWith("/api/v1/auth/google/callback"));
  // same Google account again: same user, no duplicate
  const again = await googleRoundTrip({ sub: "g-1", email: "new.google@gmail.com", emailVerified: true, name: "Renamed" });
  assert.equal((await call("/auth/me", { cookie: sessionCookie(again) })).json.data.user.id, (await call("/auth/me", { cookie })).json.data.user.id);
  assert.equal(again.location, "https://app.example.test/welcome?next=%2Fdashboard", "still has no password or language");
  // a password account with the same email is linked, and keeps working with its password
  await call("/auth/register", { method: "POST", body: { name: "Both Ways", email: "both@example.com", password: "long-enough-1" } });
  const linked = await googleRoundTrip({ sub: "g-2", email: "both@example.com", emailVerified: true, name: "Both Ways" });
  assert.equal((await call("/auth/me", { cookie: sessionCookie(linked) })).json.data.user.name, "Both Ways");
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "both@example.com", password: "long-enough-1" } })).status, 200);
  // a staff account signs in with Google into the staff area; Google never creates staff accounts
  const staffGoogle = await googleRoundTrip({ sub: "g-3", email: "mehra.demo@example.com", emailVerified: true, name: "x" }, "/cases");
  assert.equal(staffGoogle.location, "https://app.example.test/admin/dashboard", "a patient-area next path is not used for staff");
  // unverified email, bad state, cancelled consent, open-redirect attempt
  const unverified = await googleRoundTrip({ sub: "g-4", email: "fake@example.com", emailVerified: false, name: "x" });
  assert.equal(unverified.location, "https://app.example.test/login?error=google-unverified");
  assert.ok(!sessionCookie(unverified));
  const badState = await fetch(`${base}/auth/google/callback?code=x&state=forged`, { redirect: "manual" });
  assert.equal(badState.headers.get("location"), "https://app.example.test/login?error=google-expired");
  const cancelled = await fetch(`${base}/auth/google/callback?error=access_denied`, { redirect: "manual" });
  assert.equal(cancelled.headers.get("location"), "https://app.example.test/login?error=google-cancelled");
  const evil = await googleRoundTrip({ sub: "g-5", email: "evil@example.com", emailVerified: true, name: "x" }, "//evil.example/steal");
  assert.equal(evil.location, "https://app.example.test/welcome?next=%2Fdashboard&joined=google");
  // a Google-only account cannot be signed into with any password
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "new.google@gmail.com", password: "anything-at-all" } })).status, 401);
  // the signed state cookie must never work as a session
  const start = await fetch(`${base}/auth/google`, { redirect: "manual" });
  const stateToken = start.headers.get("set-cookie").split(";")[0].split("=")[1];
  assert.equal((await call("/state", { cookie: `medaudit_session=${stateToken}` })).status, 401);
});

test("caregiver access: owner shares one case, caregiver can act but not change consent or access; revocation is immediate", async () => {
  const owner = await signup("Owner Person");
  const helper = await signup("Helper Person");
  const created = await act(owner, "createAuditCase", { type: "Self-pay", patient: "Owner Person", hospital: "City Hospital", city: "Pune", treatment: "Checkup", billAmount: 5000, documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 100, evidenceType: "Itemized bill" }], consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  const caseId = created.json.data.result.item.id;
  assert.equal((await act(owner, "grantCaregiverAccess", { caseId, caregiverId: "x", caregiverName: "x", relationship: "Parent", expiresAt: "2027-01-01", attestation: true })).status, 404, "grant is not callable through /actions");
  const expiresAt = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const noAccount = await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: owner, body: { email: "nobody@example.com", relationship: "Parent", expiresAt, attestation: true } });
  assert.equal(noAccount.status, 404);
  const granted = await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: owner, body: { email: emailOf(helper).toUpperCase(), relationship: "Child", expiresAt, attestation: true } });
  assert.equal(granted.status, 200, JSON.stringify(granted.json));
  assert.equal(granted.json.data.result.ok, true, granted.json.data.result.message);
  const helperView = (await call("/state", { cookie: helper })).json.data.snapshot;
  assert.ok(helperView.cases.some((c) => c.id === caseId));
  assert.equal((await act(helper, "submitFeedback", { caseId, type: "Other", message: "The admission date looks wrong to me." })).json.data.result.ok, true);
  assert.equal((await act(helper, "setConsent", { caseId, purpose: "expertReview", granted: false })).status, 404);
  const grantId = helperView.cases.find((c) => c.id === caseId).caregivers[0].id;
  assert.equal((await act(helper, "revokeCaregiverAccess", { caseId, grantId })).status, 404);
  assert.equal((await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: helper, body: { email: emailOf(owner), relationship: "Parent", expiresAt, attestation: true } })).status, 404);
  assert.equal((await act(owner, "revokeCaregiverAccess", { caseId, grantId })).json.data.result.ok, true);
  assert.ok(!(await call("/state", { cookie: helper })).json.data.snapshot.cases.some((c) => c.id === caseId));
  assert.equal((await act(helper, "submitFeedback", { caseId, type: "Other", message: "Trying again after revocation." })).status, 404);
});

test("automated extraction after intake, encrypted storage, evidence pack, audit chain, access log", async () => {
  const patient = await signup("Extract Person");
  const staff = await staffLogin();
  const created = await act(patient, "createAuditCase", { type: "Self-pay", patient: "Extract Person", hospital: "City Hospital", city: "Pune", treatment: "Fever", billAmount: 12000, documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Itemized bill" }], consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  const caseId = created.json.data.result.item.id;
  const doc = created.json.data.snapshot.documents.find((d) => d.caseId === caseId);
  const original = Buffer.from("%PDF-1.4 secret bill content");
  assert.equal((await call(`/documents/${doc.id}/file`, { method: "PUT", cookie: patient, raw: original })).status, 200);
  const raw = await services.files.raw(doc.id);
  assert.ok(raw.encrypted && !raw.data.includes(Buffer.from("secret bill")), "file is encrypted at rest");

  // demo rows are disabled in AI mode, and clients cannot record "ai" rows or write access-log entries themselves
  assert.equal((await act(patient, "simulateDemoExtraction", caseId)).json.data.result.ok, false);
  assert.equal((await act(staff, "recordAccessEvent", { action: "x", detail: "y" })).status, 404);

  const accepted = await act(staff, "intakeDecision", caseId, "Accepted", [], "");
  assert.equal(accepted.json.data.result.extraction?.ok, true, JSON.stringify(accepted.json.data.result));
  let snap = (await call("/state", { cookie: patient })).json.data.snapshot;
  const item = snap.cases.find((c) => c.id === caseId);
  assert.equal(item.status, "Needs User Confirmation");
  const lines = snap.lineItems.filter((l) => l.caseId === caseId);
  assert.equal(lines.length, 3);
  assert.ok(lines.every((l) => !l.demoGenerated && l.sourcePage > 0));
  assert.equal(lines.filter((l) => l.status === "Needs confirmation").length, 1, "only the low-confidence row needs the patient");
  assert.equal((await call(`/cases/${caseId}/extract`, { method: "POST", cookie: staff })).json.data.result.ok, false, "cannot extract twice");

  // patient confirms, staff audits, reviews and publishes
  const ok = async (label, promise) => { const r = await promise; assert.equal(r.json.data?.result?.ok, true, `${label}: ${JSON.stringify(r.json)}`); return r.json.data; };
  for (const l of lines) await ok("confirm", act(patient, "confirmLine", caseId, l.id, l.quantity));
  await ok("confirm all", act(patient, "confirmExtraction", caseId));
  await ok("audit", act(staff, "runCaseAudit", caseId));
  for (const l of lines) await ok("review", act(staff, "recordAuditReview", { caseId, lineId: l.id, reviewerRole: "analyst", decision: "Verified legitimate", rationale: "Matches the bill page" }));
  const { QUALITY_REVIEW_ITEMS } = await import("../../src/lib/engine/store-core.ts");
  for (const key of QUALITY_REVIEW_ITEMS) await ok("qa", act(staff, "setQualityChecklistItem", caseId, key, true));
  await ok("qa done", act(staff, "completeQualityReview", caseId));
  await ok("status", act(staff, "updateCaseStatus", caseId, "Report Pending Approval", "Approve", "Ready"));
  await ok("publish", act(staff, "prepareReport", { caseId, action: "approve" }));

  const stranger = await signup("Stranger");
  assert.equal((await fetch(`${base}/cases/${caseId}/evidence-pack`, { headers: { cookie: stranger } })).status, 404);
  const pack = await fetch(`${base}/cases/${caseId}/evidence-pack`, { headers: { cookie: patient } });
  assert.equal(pack.status, 200);
  assert.equal(pack.headers.get("content-type"), "application/zip");
  const zip = Buffer.from(await pack.arrayBuffer());
  assert.equal(zip.readUInt32LE(0), 0x04034b50, "starts with a ZIP local header");
  for (const name of ["README.txt", "report.html", "manifest.json", "documents/01-bill.pdf"]) assert.ok(zip.includes(Buffer.from(name)), `pack contains ${name}`);
  assert.ok(zip.includes(original), "pack contains the original (decrypted) document bytes");

  const download = await fetch(`${base}/documents/${doc.id}/file`, { headers: { cookie: patient } });
  assert.ok(Buffer.from(await download.arrayBuffer()).equals(original));

  const staffView = (await call("/state", { cookie: staff })).json.data.snapshot;
  assert.ok(staffView.auditLogs.some((l) => l.title === "Evidence pack exported"));
  assert.ok(staffView.auditLogs.some((l) => l.title === "Document viewed"));
  assert.ok(staffView.auditLogs.every((l) => /^[0-9a-f]{64}$/.test(l.hash)), "every stored log entry is sealed");
  const chain = await call("/admin/audit-log/verify", { cookie: staff });
  assert.equal(chain.json.data.ok, true, JSON.stringify(chain.json.data));
  assert.equal((await call("/admin/audit-log/verify", { cookie: patient })).status, 403);
  assert.equal(extractorCalls, 1);
});

test("tampering with a sealed audit entry is detected", async () => {
  const { verifyAuditLogs } = await import("../src/services/audit-chain.ts");
  const loaded = await services.state.load();
  const logs = structuredClone(loaded.snapshot.auditLogs);
  assert.equal(verifyAuditLogs(logs).ok, true);
  logs[Math.floor(logs.length / 2)].detail = "edited later";
  const report = verifyAuditLogs(logs);
  assert.equal(report.ok, false);
  assert.match(report.brokenAt.reason, /changed/);
});

test("staff see real accounts with masked emails; preferences are saved on the account", async () => {
  const staff = await staffLogin();
  const users = (await call("/admin/users", { cookie: staff })).json.data.users;
  assert.ok(users.some((u) => u.id === "user-ananya" && u.cases > 0));
  assert.ok(users.some((u) => u.emailHint === "an•••@example.com"));
  assert.ok(users.every((u) => !("email" in u) && !("mobile" in u) && !("mobileHint" in u)), "full emails and phone numbers are not sent");
  const patient = await signup("Prefs Person");
  assert.equal((await call("/admin/users", { cookie: patient })).status, 403);
  const saved = await call("/auth/me/preferences", { method: "PUT", cookie: patient, body: { language: "Hindi", email: false } });
  assert.equal(saved.status, 200);
  assert.deepEqual((await call("/auth/me", { cookie: patient })).json.data.preferences, { language: "Hindi", email: false });
  assert.deepEqual((await call("/auth/me", { cookie: patient })).json.data.onboarding, { language: false, password: false });
});

test("a failed bill reading is saved for staff and can be retried; only staff run the audit checks", async () => {
  const patient = await signup("Retry Person");
  const staff = await staffLogin();
  const created = await act(patient, "createAuditCase", { type: "Self-pay", patient: "Retry Person", hospital: "City Hospital", city: "Pune", treatment: "Fever", billAmount: 12000, documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Itemized bill" }, { name: "summary.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Discharge summary" }], consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  const caseId = created.json.data.result.item.id;
  const [bill, summary] = ["Itemized bill", "Discharge summary"].map((type) => created.json.data.snapshot.documents.find((d) => d.caseId === caseId && d.evidenceType === type));
  assert.equal((await call(`/documents/${bill.id}/file`, { method: "PUT", cookie: patient, raw: Buffer.from("%PDF-1.4 bill") })).status, 200);
  // the summary's upload never arrives: the record stays "metadata only" and staff can see that
  let view = (await call("/state", { cookie: staff })).json.data.snapshot;
  assert.equal(view.documents.find((d) => d.id === bill.id).storageStatus, "stored externally");
  assert.equal(view.documents.find((d) => d.id === summary.id).storageStatus, "metadata only");

  failNextExtraction = true;
  const accepted = await act(staff, "intakeDecision", caseId, "Accepted", [], "");
  assert.equal(accepted.json.data.result.extraction.ok, false);
  view = (await call("/state", { cookie: staff })).json.data.snapshot;
  const item = view.cases.find((c) => c.id === caseId);
  assert.equal(item.status, "Documents Received");
  assert.equal(item.automation.extraction.ok, false);
  assert.match(item.automation.extraction.message, /busy/);
  assert.ok(item.events.some((e) => e.title === "Automated bill reading failed"));

  const retry = await call(`/cases/${caseId}/extract`, { method: "POST", cookie: staff });
  assert.equal(retry.json.data.result.ok, true, JSON.stringify(retry.json));
  assert.equal(retry.json.data.snapshot.cases.find((c) => c.id === caseId).automation.extraction.ok, true);

  let snap = (await call("/state", { cookie: patient })).json.data.snapshot;
  for (const l of snap.lineItems.filter((l) => l.caseId === caseId)) await act(patient, "confirmLine", caseId, l.id, l.quantity);
  assert.equal((await act(patient, "confirmExtraction", caseId)).json.data.result.ok, true);
  assert.equal((await act(patient, "runCaseAudit", caseId)).status, 403, "patients no longer run the checks");
  assert.equal((await act(staff, "runCaseAudit", caseId)).json.data.result.ok, true);
  assert.equal((await call("/translate", { method: "POST", cookie: patient, body: { texts: ["hello"] } })).status, 503, "no translator in tests");
});
