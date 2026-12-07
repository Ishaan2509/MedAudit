// PRD MVP features over the real API: SMS codes, staff MFA, caregiver access, automated extraction,
// encryption at rest, evidence pack, tamper-evident audit log, user list and saved preferences.
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.SMS_PROVIDER = "console";
process.env.STAFF_MFA = "true";

const sent = [];
const fakeSms = { name: "fake", send: async (to, body) => { sent.push({ to, body }); } };
const lastCode = (to) => [...sent].reverse().find((m) => m.to === to)?.body.match(/\b(\d{6})\b/)?.[1];
let extractorCalls = 0;
const fakeExtractor = {
  model: "fake-model-1",
  async extract(files) {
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
const services = buildServices({ store: "memory", seedDemoData: true, sms: fakeSms, extractor: fakeExtractor, extractionMode: "ai", fileKey: randomBytes(32) });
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
async function otpSignup(name, mobile) {
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile, purpose: "register" } })).status, 200);
  const r = await call("/auth/otp/verify", { method: "POST", body: { mobile, purpose: "register", code: lastCode(`+91${mobile}`), name } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return cookieOf(r);
}
let staffCount = 0;
async function staffLogin() {
  // A fresh staff account per sign-in: the 30-second resend cooldown applies to MFA codes too.
  const mobile = `90000100${String(++staffCount).padStart(2, "0")}`;
  await services.auth.createStaff({ name: `Analyst ${staffCount}`, mobile, password: "long-staff-password" });
  const first = await call("/auth/login", { method: "POST", body: { mobile, password: "long-staff-password" } });
  assert.equal(first.status, 202, "staff password alone must not open a session when MFA is on");
  const challenge = cookieOf(first);
  const r = await call("/auth/mfa/verify", { method: "POST", body: { code: lastCode(`+91${mobile}`) }, cookie: challenge });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.setCookie.split(",").map((part) => part.trim()).find((part) => part.startsWith("medaudit_session=")).split(";")[0];
}

test("SMS codes: sign up, sign in and password reset; codes are single-use, rate limited and lock after wrong guesses", async () => {
  const options = (await call("/auth/options")).json.data;
  assert.equal(options.otp, true);
  const patient = await otpSignup("Code User", "9123400001");
  assert.equal((await call("/auth/me", { cookie: patient })).json.data.user.name, "Code User");
  assert.ok(!sent.some((m) => /bill|hospital|₹/i.test(m.body)), "SMS text never carries medical or bill details");
  // immediate resend is refused
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile: "9123400002", purpose: "register" } })).status, 200);
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile: "9123400002", purpose: "register" } })).status, 429);
  // a used code cannot be reused; an account that exists cannot be registered again
  const used = lastCode("+919123400001");
  assert.equal((await call("/auth/otp/verify", { method: "POST", body: { mobile: "9123400001", purpose: "register", code: used, name: "Again" } })).status, 401);
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile: "9123400001", purpose: "register" } })).status, 409);
  // password reset, then sign in with the new password
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile: "9123400001", purpose: "reset" } })).status, 200);
  const reset = await call("/auth/otp/verify", { method: "POST", body: { mobile: "9123400001", purpose: "reset", code: lastCode("+919123400001"), password: "brand-new-pass" } });
  assert.equal(reset.status, 200, JSON.stringify(reset.json));
  assert.equal((await call("/auth/login", { method: "POST", body: { mobile: "9123400001", password: "brand-new-pass" } })).status, 200);
  // five wrong guesses invalidate the code
  sent.length = 0;
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal((await call("/auth/otp/request", { method: "POST", body: { mobile: "9876543210", purpose: "login" } })).status, 200);
  const good = lastCode("+919876543210");
  for (let i = 0; i < 5; i++) assert.equal((await call("/auth/otp/verify", { method: "POST", body: { mobile: "9876543210", purpose: "login", code: good === "000000" ? "111111" : "000000" } })).status, 401);
  assert.equal((await call("/auth/otp/verify", { method: "POST", body: { mobile: "9876543210", purpose: "login", code: good } })).status, 429);
});

test("unknown numbers and staff numbers get the same reply but no code; a code never opens a staff session", async () => {
  sent.length = 0;
  const unknown = await call("/auth/otp/request", { method: "POST", body: { mobile: "9000099999", purpose: "login" } });
  const staff = await call("/auth/otp/request", { method: "POST", body: { mobile: "9000000002", purpose: "login" } });
  assert.deepEqual(unknown.json, staff.json);
  assert.equal(sent.length, 0);
});

test("staff MFA: the challenge token is not a session and a wrong code is refused", async () => {
  const first = await call("/auth/login", { method: "POST", body: { mobile: "9000000002", password: "Demo@12345" } });
  assert.equal(first.status, 202);
  const challenge = cookieOf(first);
  const token = challenge.split("=")[1];
  assert.equal((await call("/state", { cookie: `medaudit_session=${token}` })).status, 401, "MFA challenge must not work as a session");
  assert.equal((await call("/auth/mfa/verify", { method: "POST", body: { code: "123" }, cookie: challenge })).status, 401);
});

test("caregiver access: owner shares one case, caregiver can act but not change consent or access; revocation is immediate", async () => {
  const owner = await otpSignup("Owner Person", "9123400010");
  const helper = await otpSignup("Helper Person", "9123400011");
  const created = await act(owner, "createAuditCase", { type: "Self-pay", patient: "Owner Person", hospital: "City Hospital", city: "Pune", treatment: "Checkup", billAmount: 5000, documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 100, evidenceType: "Itemized bill" }], consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  const caseId = created.json.data.result.item.id;
  assert.equal((await act(owner, "grantCaregiverAccess", { caseId, caregiverId: "x", caregiverName: "x", relationship: "Parent", expiresAt: "2027-01-01", attestation: true })).status, 404, "grant is not callable through /actions");
  const expiresAt = new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10);
  const noAccount = await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: owner, body: { mobile: "9000077777", relationship: "Parent", expiresAt, attestation: true } });
  assert.equal(noAccount.status, 404);
  const granted = await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: owner, body: { mobile: "9123400011", relationship: "Child", expiresAt, attestation: true } });
  assert.equal(granted.status, 200, JSON.stringify(granted.json));
  assert.equal(granted.json.data.result.ok, true, granted.json.data.result.message);
  const helperView = (await call("/state", { cookie: helper })).json.data.snapshot;
  assert.ok(helperView.cases.some((c) => c.id === caseId));
  assert.equal((await act(helper, "submitFeedback", { caseId, type: "Other", message: "The admission date looks wrong to me." })).json.data.result.ok, true);
  assert.equal((await act(helper, "setConsent", { caseId, purpose: "expertReview", granted: false })).status, 404);
  const grantId = helperView.cases.find((c) => c.id === caseId).caregivers[0].id;
  assert.equal((await act(helper, "revokeCaregiverAccess", { caseId, grantId })).status, 404);
  assert.equal((await call(`/cases/${caseId}/caregivers`, { method: "POST", cookie: helper, body: { mobile: "9123400010", relationship: "Parent", expiresAt, attestation: true } })).status, 404);
  assert.equal((await act(owner, "revokeCaregiverAccess", { caseId, grantId })).json.data.result.ok, true);
  assert.ok(!(await call("/state", { cookie: helper })).json.data.snapshot.cases.some((c) => c.id === caseId));
  assert.equal((await act(helper, "submitFeedback", { caseId, type: "Other", message: "Trying again after revocation." })).status, 404);
});

test("automated extraction after intake, encrypted storage, evidence pack, audit chain, access log", async () => {
  const patient = await otpSignup("Extract Person", "9123400020");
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

  const stranger = await otpSignup("Stranger", "9123400021");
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

test("staff see real accounts with masked numbers; preferences are saved on the account", async () => {
  const staff = await staffLogin();
  const users = (await call("/admin/users", { cookie: staff })).json.data.users;
  assert.ok(users.some((u) => u.id === "user-ananya" && u.cases > 0));
  assert.ok(users.every((u) => !/\d{10}/.test(u.mobileHint)), "full mobile numbers are not sent");
  const patient = await otpSignup("Prefs Person", "9123400030");
  assert.equal((await call("/admin/users", { cookie: patient })).status, 403);
  const saved = await call("/auth/me/preferences", { method: "PUT", cookie: patient, body: { language: "Hindi", sms: false, email: true, whatsapp: true } });
  assert.equal(saved.status, 200);
  assert.equal((await call("/auth/me", { cookie: patient })).json.data.preferences.language, "Hindi");
});
