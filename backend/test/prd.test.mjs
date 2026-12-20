// PRD completion features over the real API (reference data, document jobs, and the features added after them).
import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.APP_URL = "https://app.example.test";
process.env.CRON_SECRET = "cron-secret-for-tests";

const fakeExtractor = {
  model: "fake-model",
  async extract(files) {
    return {
      model: "fake-model",
      rows: [
        { description: "Inj Ceftriaxone 1g", quantity: 2, unitRate: 120, amount: 240, page: 1, confidence: 0.97, category: "Medicines", documentId: files[0].documentId, medicine: { ingredient: "Ceftriaxone", strength: "1 g", dosageForm: "Injection" }, box: [100, 50, 130, 950] },
        { description: "CBC", quantity: 1, unitRate: 900, amount: 900, page: 1, confidence: 0.97, category: "Laboratory tests", code: "DEMO-CBC", documentId: files[0].documentId },
      ],
      header: { billTotal: 1140, pageCount: 1 }, warnings: [],
    };
  },
};
const classified = [];
const fakeClassifier = { async classify(file) { classified.push(file.name); return { type: file.name.includes("policy") ? "Insurance policy" : "Itemized bill", confidence: 0.95, model: "fake-classifier" }; } };
const fakePolicyReader = {
  async read(files) {
    assert.ok(files.some((f) => f.name === "my_policy.pdf"));
    return { model: "fake", terms: { sumInsured: { value: "₹5,00,000", page: 1, quote: "Sum Insured: Rs. 5,00,000" }, roomRentLimit: { value: "1% of SI per day", page: 3, quote: "Room rent capped at 1% of Sum Insured per day" } }, claimNumber: "CLM-1", denial: { statedReason: "Room rent above eligibility", page: 1, quote: "proportionate deduction applied" }, ambiguous: ["roomRentLimit"] };
  },
};

const { createHmac } = await import("node:crypto");
const { RazorpayClient } = await import("../src/services/razorpay.ts");
// Real signature checks with test secrets; only order creation is faked (no network).
const razorpay = new RazorpayClient("rzp_test_key", "test-key-secret", "test-webhook-secret");
let orders = 0;
razorpay.createOrder = async ({ amountPaise }) => ({ id: `order_${++orders}`, amount: amountPaise, currency: "INR" });
const sentMail = [];
const fakeMailer = { async send(message) { sentMail.push(message); } };
const { buildServices, useServicesForTesting, ensureDemoReferences } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: true, extractor: fakeExtractor, extractionMode: "ai", classifier: fakeClassifier, policyReader: fakePolicyReader, mailer: fakeMailer, payments: razorpay, expertReviewFee: 499, reader: null, translator: null, fileKey: randomBytes(32), jobsMode: "inline" });
await services.runner.ensureInitialised();
await services.auth.ensureDemoUsers();
await ensureDemoReferences(services);
useServicesForTesting(services);
const { app } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

export async function call(path, { method = "GET", body, cookie, raw, headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, setCookie: res.headers.get("set-cookie"), res };
}
const cookieOf = (r) => r.setCookie.split(";")[0];
const act = (cookie, name, ...args) => call(`/actions/${name}`, { method: "POST", body: { args }, cookie });
const ok = async (label, promise) => { const r = await promise; assert.equal(r.json.data?.result?.ok, true, `${label}: ${JSON.stringify(r.json).slice(0, 600)}`); return r.json.data; };
let people = 0;
async function signup(name) {
  const email = `prd${++people}@example.com`;
  const r = await call("/auth/register", { method: "POST", body: { name, email, password: "long-enough-1" } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  if (r.setCookie) return cookieOf(r);
  // Email is switched on in this suite, so the address must be confirmed first (as if the link was opened).
  const user = await services.auth.findUserByEmail(email);
  await services.users.update(user.id, { emailVerified: true });
  return cookieOf(await call("/auth/login", { method: "POST", body: { email, password: "long-enough-1" } }));
}
let staffCount = 0;
async function staffLogin(name) {
  const email = `prd-staff${++staffCount}@medaudit.example`;
  await services.auth.createStaff({ name: name ?? `Staff ${staffCount}`, email, password: "long-staff-password" });
  const r = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return cookieOf(r);
}

test("reference datasets: draft, CSV import, maker-checker approval, search, retirement", async () => {
  const maker = await staffLogin("Maker");
  const checker = await staffLogin("Checker");
  const created = await ok("create", act(maker, "createReferenceDataset", { kind: "nppa-ceiling", name: "NPPA test list", owner: "NPPA", sourceDocumentRef: "S.O. 1(E)", verifiedOn: "2026-12-01", states: ["All India"], conditions: "Scheduled formulations only; excludes GST.", effectiveFrom: "2026-01-01", version: "1", nextReviewDate: "2027-06-01" }));
  const datasetId = created.result.datasetId;
  const csv = "name,unit,rate,ingredient,strength,dosage_form\nAmoxicillin 500 mg capsule,per capsule,3.1,Amoxicillin,500 mg,Capsule\nBroken,per capsule,abc,X,1 mg,Capsule\n";
  const imported = await call(`/reference/datasets/${datasetId}/entries`, { method: "PUT", body: { csv }, cookie: maker });
  assert.equal(imported.json.data.result.ok, true, JSON.stringify(imported.json));
  assert.equal(imported.json.data.result.problemCount, 1);
  const patient = await signup("Nosy Patient");
  assert.equal((await call(`/reference/datasets/${datasetId}/entries`, { method: "PUT", body: { csv }, cookie: patient })).status, 403);
  assert.equal((await act(maker, "reviewReferenceDataset", { datasetId, decision: "approve", note: "self" })).json.data.result.ok, false, "maker cannot approve");
  await ok("approve", act(checker, "reviewReferenceDataset", { datasetId, decision: "approve", note: "Checked against the gazette PDF" }));
  assert.equal((await call(`/reference/datasets/${datasetId}/entries`, { method: "PUT", body: { csv }, cookie: maker })).status, 409, "approved datasets are immutable");
  const search = await call(`/reference/datasets/${datasetId}/entries?q=amox`, { cookie: checker });
  assert.equal(search.json.data.entries.length, 1);
  await ok("retire", act(checker, "retireReferenceDataset", { datasetId, reason: "Superseded notification" }));
  const state = (await call("/state", { cookie: patient })).json.data.snapshot;
  assert.equal(state.referenceDatasets.length, 0, "patients do not receive internal reference data");
});

test("document jobs: file-name and model classification, policy reading, extraction with formulation, regulated price check", async () => {
  const patient = await signup("Policy Person");
  const staff = await staffLogin();
  const created = await act(patient, "createAuditCase", { type: "Reimbursement", patient: "Policy Person", hospital: "City Hospital", city: "New Delhi", state: "Delhi", treatment: "Fever", billAmount: 1140, admissionDate: "2026-03-01", dischargeDate: "2026-03-03",
    documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Itemized bill" }, { name: "my_policy.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Lab report" }],
    consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } });
  const caseId = created.json.data.result.item.id;
  const docs = created.json.data.snapshot.documents.filter((d) => d.caseId === caseId);
  for (const doc of docs) assert.equal((await call(`/documents/${doc.id}/file`, { method: "PUT", cookie: patient, raw: Buffer.from("%PDF-1.4 x") })).status, 200);
  let snap = (await call("/state", { cookie: patient })).json.data.snapshot;
  const policyDoc = snap.documents.find((d) => d.name === "my_policy.pdf");
  assert.equal(policyDoc.classification.needsConfirmation, true, "a document typed as a lab report that looks like a policy needs confirmation");
  assert.equal(policyDoc.classification.method, "model");
  assert.ok(classified.includes("my_policy.pdf"));
  await ok("confirm type", act(patient, "confirmDocumentType", { documentId: policyDoc.id, type: "Insurance policy" }));
  const stranger = await signup("Stranger");
  assert.equal((await act(stranger, "confirmDocumentType", { documentId: policyDoc.id, type: "Receipt" })).json.data.result.ok, false);

  const accepted = await act(staff, "intakeDecision", caseId, "Accepted", [], "");
  assert.equal(accepted.json.data.result.extraction?.ok, true, JSON.stringify(accepted.json.data.result));
  snap = (await call("/state", { cookie: staff })).json.data.snapshot;
  const item = snap.cases.find((c) => c.id === caseId);
  assert.equal(item.policyTerms.enteredBy, "Automated reading");
  assert.equal(item.policyTerms.terms.sumInsured.page, 1);
  assert.match(item.policyTerms.terms.sumInsured.quote, /5,00,000/);
  assert.deepEqual(item.policyTerms.ambiguousKeys, ["roomRentLimit"]);
  assert.equal(item.policyTerms.denial.statedReason, "Room rent above eligibility");
  const lines = snap.lineItems.filter((l) => l.caseId === caseId);
  const med = lines.find((l) => l.chargeCategory === "Medicines");
  assert.equal(med.medicine.ingredient, "Ceftriaxone");
  assert.deepEqual(med.sourceRegion, [100, 50, 130, 950]);
  const jobs = (await call(`/admin/jobs?caseId=${caseId}`, { cookie: staff })).json.data.jobs;
  assert.ok(jobs.some((j) => j.type === "extract-bill" && j.status === "done"));
  assert.ok(jobs.some((j) => j.type === "read-policy" && j.status === "done"));

  for (const l of lines) await ok("confirm", act(patient, "confirmLine", caseId, l.id, l.quantity));
  await ok("confirm all", act(patient, "confirmExtraction", caseId));
  // Demo NPPA data: ceftriaxone 1 g injection ₹42 per vial + 12% GST = ₹47.04; billed ₹120 per vial.
  await ok("map", act(staff, "setLineReferenceMatch", { caseId, lineId: med.id, datasetId: "REF-DEMO-NPPA", key: "ceftriaxone|1g|injection", unitsPerBilledUnit: 1, note: "Vial per billed unit" }));
  const audit = await ok("audit", act(staff, "runCaseAudit", caseId));
  const check = audit.snapshot.auditChecks.find((c) => c.lineId === med.id && c.type === "regulated price");
  assert.equal(check.status, "potential");
  assert.equal(check.amountAtIssue, 145.92);
  // The CBC is on the demo CGHS schedule, but the patient is not a verified CGHS beneficiary: informational only.
  const cbc = audit.snapshot.auditChecks.find((c) => c.type === "scheme tariff" && c.inputs.entryCode === "DEMO-CBC");
  assert.equal(cbc.status, "not_applicable");
  assert.equal(cbc.inputs.informational, true);
});

test("cron and internal job endpoints are protected", async () => {
  assert.equal((await call("/cron/daily")).status, 401);
  assert.equal((await call("/cron/daily", { headers: { authorization: "Bearer wrong" } })).status, 401);
  const r = await call("/cron/daily", { headers: { authorization: "Bearer cron-secret-for-tests" } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  assert.equal((await call("/internal/jobs/run", { method: "POST" })).status, 404);
});

async function newCase(patient, extra = {}) {
  const created = await act(patient, "createAuditCase", { type: "Self-pay", patient: "Assist Person", hospital: "City Hospital", city: "Chennai", state: "Tamil Nadu", treatment: "Surgery", billAmount: 90000, documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 20, evidenceType: "Itemized bill" }], consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false }, ...extra });
  return { caseId: created.json.data.result.item.id, snapshot: created.json.data.snapshot };
}

test("assistance: consented screening, hardship letter, payment plan needs provider confirmation, safety flag", async () => {
  const patient = await signup("Assist Person");
  const staff = await staffLogin();
  const stranger = await signup("Stranger Two");
  const { caseId, snapshot } = await newCase(patient);
  assert.equal((await act(patient, "saveAssistanceScreening", { caseId, consent: false, answers: {} })).json.data.result.ok, false);
  const screened = await ok("screen", act(patient, "saveAssistanceScreening", { caseId, consent: true, answers: { state: "Tamil Nadu", ageOfPatient: 72 } }));
  const results = screened.snapshot.cases.find((c) => c.id === caseId).assistance.results;
  assert.ok(results.some((r) => r.schemeId === "SCH-CMCHIS"));
  assert.equal(results.find((r) => r.schemeId === "SCH-VAYVANDANA").verdict, "potentially relevant");
  assert.equal((await act(stranger, "saveAssistanceScreening", { caseId, consent: true, answers: {} })).status, 404);
  assert.equal((await act(staff, "saveAssistanceScreening", { caseId, consent: true, answers: {} })).status, 403);

  await ok("hardship", act(patient, "saveHardshipRequest", { caseId, requestType: "charity-review", circumstances: "I lost my job last month and have no savings left.", requestedRemedy: "Review under your charity scheme", includeIncome: false, incomeBand: "under-10k" }));
  await ok("plan", act(patient, "savePaymentPlan", { caseId, principal: 90000, months: 6, annualInterestPercent: 0, upfrontFee: 0, firstDueDate: "2027-01-15" }));
  assert.equal((await act(patient, "updatePaymentPlanStatus", { caseId, status: "agreed by provider" })).json.data.result.ok, false, "needs the written confirmation");
  const docId = snapshot.documents.find((d) => d.caseId === caseId).id;
  await ok("agreed", act(patient, "updatePaymentPlanStatus", { caseId, status: "agreed by provider", providerConfirmationDocumentId: docId }));
  const cleared = await ok("clear", act(patient, "clearAssistanceData", { caseId }));
  const after = cleared.snapshot.cases.find((c) => c.id === caseId).assistance;
  assert.equal(after.answers, undefined);
  assert.equal(after.paymentPlan.status, "agreed by provider");

  await ok("flag", act(patient, "raiseSafetyFlag", { caseId, kind: "Urgent care / discharge", detail: "Discharge is being held until we pay in full." }));
  let item = (await call("/state", { cookie: staff })).json.data.snapshot.cases.find((c) => c.id === caseId);
  assert.equal(item.priority, "High");
  assert.equal((await act(patient, "handleSafetyFlag", { caseId, flagId: item.safetyFlags[0].id, note: "x" })).status, 403);
  await ok("handle", act(staff, "handleSafetyFlag", { caseId, flagId: item.safetyFlags[0].id, note: "Called the patient and the hospital's patient relations desk." }));
  // FR-029 is off unless the feature flag is set.
  assert.equal((await act(patient, "grantNegotiationAuthorization", { caseId, scope: ["bill"], recipients: ["City Hospital"], days: 10, signedName: "Assist Person", feeDisclosureAccepted: true })).json.data.result.ok, false);
});

test("new notifications are emailed once, with no case details", async () => {
  const patient = await signup("Notify Person");
  const staff = await staffLogin();
  const { caseId } = await newCase(patient, { patient: "Notify Person", treatment: "Confidential procedure" });
  const r = await act(staff, "intakeDecision", caseId, "More Information Required", ["Discharge summary"], "Please upload the discharge summary");
  assert.equal(r.json.data.result.ok, true, JSON.stringify(r.json));
  const mail = sentMail.filter((m) => m.text.includes(caseId));
  assert.ok(mail.length >= 1);
  assert.ok(mail.every((m) => !m.text.includes("Confidential") && !m.html.includes("Confidential") && !m.text.includes("discharge")));
  const count = sentMail.length;
  await call("/cron/daily", { headers: { authorization: "Bearer cron-secret-for-tests" } });
  assert.equal(sentMail.length, count, "nothing is sent twice");
  // Turning email updates off stops them.
  assert.equal((await call("/auth/me/preferences", { method: "PUT", cookie: patient, body: { language: "English", email: false } })).status, 200);
  await act(staff, "intakeDecision", caseId, "More Information Required", ["Prescription"], "Please upload the prescription");
  assert.equal(sentMail.length, count);
});

test("staff authenticator app: setup, second step at sign-in, code reuse blocked", async (t) => {
  const { totpAt } = await import("../src/services/totp.ts");
  const email = "mfa-staff@medaudit.example";
  await services.auth.createStaff({ name: "MFA Staff", email, password: "long-staff-password" });
  const first = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  const cookie = cookieOf(first);
  const setup = await call("/auth/mfa/setup", { method: "POST", cookie, body: {} });
  assert.equal(setup.status, 200, JSON.stringify(setup.json));
  const secret = setup.json.data.secret;
  assert.match(setup.json.data.otpauthUrl, /^otpauth:\/\/totp\//);
  const step = Math.floor(Date.now() / 30_000);
  assert.equal((await call("/auth/mfa/verify", { method: "POST", cookie, body: { code: totpAt(secret, step) } })).status, 200);
  // From here on the setting is on (STAFF_MFA_REQUIRED=true): an account with an app must enter its code.
  const { env } = await import("../src/config/env.ts");
  env.staffMfaRequired = true;
  t.after(() => { env.staffMfaRequired = false; });
  // Next sign-in needs the second step; the password alone gives no session.
  const login = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  assert.equal(login.json.data.mfaRequired, true);
  assert.equal(login.setCookie, null);
  const token = login.json.data.mfaToken;
  assert.equal((await call("/state", { headers: { cookie: `medaudit_session=${token}` } })).status, 401, "the MFA token is not a session");
  assert.equal((await call("/auth/mfa/verify", { method: "POST", body: { mfaToken: token, code: totpAt(secret, step) } })).status, 401, "a used code cannot be reused");
  const ok2 = await call("/auth/mfa/verify", { method: "POST", body: { mfaToken: token, code: totpAt(secret, step + 1) } });
  assert.equal(ok2.status, 200, JSON.stringify(ok2.json));
  assert.ok(ok2.setCookie.includes("medaudit_session="));
});

async function staffWithRole(name, role) {
  const email = `role-${role.replace(/\s/g, "")}-${++staffCount}@medaudit.example`;
  await services.auth.createStaff({ name, email, password: "long-staff-password", staffRole: role });
  return cookieOf(await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } }));
}

test("staff roles: analysts see assigned and unassigned cases only; case managers assign; compliance cannot review bills", async () => {
  const admin = await staffLogin("Admin Person");
  const analystA = await staffWithRole("Analyst A", "analyst");
  const analystB = await staffWithRole("Analyst B", "analyst");
  const manager = await staffWithRole("Case Manager", "case manager");
  const compliance = await staffWithRole("Compliance Person", "compliance");
  const patient = await signup("Role Patient");
  const { caseId } = await newCase(patient);
  const users = (await call("/admin/users", { cookie: admin })).json.data.users;
  const idOf = (name) => users.find((u) => u.name === name).id;
  assert.equal(users.find((u) => u.name === "Analyst A").staffRole, "analyst");
  assert.equal((await act(analystA, "assignCase", { caseId, staff: [{ id: idOf("Analyst A"), name: "Analyst A" }] })).status, 403, "analysts do not assign");
  await ok("assign", act(manager, "assignCase", { caseId, staff: [{ id: idOf("Analyst A"), name: "Analyst A" }] }));
  const seenBy = async (cookie) => (await call("/state", { cookie })).json.data.snapshot.cases.some((c) => c.id === caseId);
  assert.equal(await seenBy(analystA), true);
  assert.equal(await seenBy(analystB), false, "assigned to someone else");
  assert.equal(await seenBy(compliance), true);
  assert.equal((await act(analystB, "intakeDecision", caseId, "Accepted", [], "")).status, 404);
  assert.equal((await act(compliance, "intakeDecision", caseId, "Accepted", [], "")).status, 403);
  assert.equal((await act(analystA, "setServiceNotice", { message: "x", level: "info" })).status, 403);
  // Role changes are for administrators only.
  assert.equal((await call(`/admin/users/${idOf("Analyst B")}/role`, { method: "PUT", cookie: analystA, body: { role: "admin" } })).status, 403);
  assert.equal((await call(`/admin/users/${idOf("Analyst B")}/role`, { method: "PUT", cookie: admin, body: { role: "insurance specialist" } })).status, 200);
});

test("state legal routes need sources and a second person's approval before patients see them; service notice", async () => {
  const editor = await staffWithRole("Compliance Editor", "compliance");
  const approver = await staffWithRole("Compliance Approver", "compliance");
  const admin = await staffLogin();
  const patient = await signup("Route Patient");
  const routeId = (await call("/state", { cookie: admin })).json.data.snapshot.stateRoutes.find((r) => r.state === "Haryana").id;
  assert.equal((await act(approver, "updateStateRoute", { routeId, patch: { sources: ["http://not-https.example"] } })).json.data.result.ok, false, "official https sources only");
  await ok("edit", act(editor, "updateStateRoute", { routeId, patch: { sources: ["https://clinicalestablishments.mohfw.gov.in/"], lastVerified: "2026-12-12", grievanceChannels: [{ name: "District registering authority", note: "Chief Medical Officer of the district" }] } }));
  assert.equal((await act(editor, "approveStateRoute", { routeId, counselName: "Adv. X", note: "ok" })).json.data.result.ok, false, "editor cannot approve own edit");
  await ok("approve", act(approver, "approveStateRoute", { routeId, counselName: "Adv. X", note: "Checked CEA adoption and the district authority" }));
  const routes = (await call("/state", { cookie: patient })).json.data.snapshot.stateRoutes;
  assert.deepEqual(routes.map((r) => r.state), ["Haryana"]);
  await ok("notice", act(admin, "setServiceNotice", { message: "Reviews are slower this week", level: "warning" }));
  assert.equal((await call("/state", { cookie: patient })).json.data.snapshot.serviceNotice.message, "Reviews are slower this week");
});

test("deletion: patient deletes a case and its files; legal hold blocks it; retention purges old closed cases; account deletion", async () => {
  const patient = await signup("Delete Person");
  const compliance = await staffWithRole("Hold Person", "compliance");
  const { caseId, snapshot } = await newCase(patient);
  const doc = snapshot.documents.find((d) => d.caseId === caseId);
  assert.equal((await call(`/documents/${doc.id}/file`, { method: "PUT", cookie: patient, raw: Buffer.from("%PDF-1.4 delete me") })).status, 200);
  assert.ok(await services.files.has(doc.id));
  await ok("hold", act(compliance, "setLegalHold", { caseId, hold: true, reason: "Consumer complaint pending" }));
  assert.equal((await act(patient, "requestCaseDeletion", { caseId, confirm: true })).json.data.result.ok, false);
  assert.equal((await call("/auth/me", { method: "DELETE", cookie: patient, body: { confirm: "DELETE" } })).status, 409);
  await ok("release", act(compliance, "setLegalHold", { caseId, hold: false, reason: "" }));
  await ok("delete", act(patient, "requestCaseDeletion", { caseId, confirm: true }));
  assert.equal(await services.files.has(doc.id), false, "the stored file is gone");
  const staffView = (await call("/state", { cookie: compliance })).json.data.snapshot;
  const tomb = staffView.cases.find((c) => c.id === caseId);
  assert.equal(tomb.patient, "Deleted");
  assert.ok(!staffView.documents.some((d) => d.caseId === caseId));

  // Retention: a closed case older than the schedule is purged by the daily job.
  const { caseId: oldCase } = await newCase(patient);
  await services.runner.runAction("recordAccessEvent", [{ action: "noop", detail: "", actor: "test" }], { id: "t", name: "t", role: "staff" }, { internal: true });
  const { mutateStore } = await import("../../src/lib/engine/store-core.ts");
  void mutateStore;
  await services.state.load().then(async (loaded) => {
    const c = loaded.snapshot.cases.find((x) => x.id === oldCase);
    c.status = "Resolved"; c.closedAt = "2020-01-01";
    await services.state.save(loaded.snapshot, loaded.rev);
  });
  await call("/cron/daily", { headers: { authorization: "Bearer cron-secret-for-tests" } });
  assert.equal((await call("/state", { cookie: compliance })).json.data.snapshot.cases.find((c) => c.id === oldCase).patient, "Deleted");

  // Account deletion removes the account; the session stops working.
  const { caseId: lastCase } = await newCase(patient);
  const gone = await call("/auth/me", { method: "DELETE", cookie: patient, body: { confirm: "DELETE" } });
  assert.equal(gone.status, 200, JSON.stringify(gone.json));
  assert.equal((await call("/auth/me", { cookie: patient })).status, 401);
  assert.equal((await call("/state", { cookie: compliance })).json.data.snapshot.cases.find((c) => c.id === lastCase).patient, "Deleted");
});

test("upload safety scan refuses scripted or encrypted PDFs and images with hidden files", async () => {
  const { structuralScan } = await import("../src/services/upload-scan.ts");
  assert.equal(structuralScan(Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >>"), "application/pdf").ok, true);
  assert.equal(structuralScan(Buffer.from("%PDF-1.4\n<< /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>"), "application/pdf").ok, false);
  assert.equal(structuralScan(Buffer.from("%PDF-1.4\n<< /S /J#61vaScript >>"), "application/pdf").ok, false, "hex-escaped names are decoded");
  assert.equal(structuralScan(Buffer.from("%PDF-1.4\n<< /Encrypt 5 0 R >>"), "application/pdf").ok, false);
  assert.equal(structuralScan(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40), Buffer.from("PK\x03\x04zip")]), "image/jpeg").ok, false);
  const patient = await signup("Scan Person");
  const { caseId, snapshot } = await newCase(patient);
  const doc = snapshot.documents.find((d) => d.caseId === caseId);
  const refused = await call(`/documents/${doc.id}/file`, { method: "PUT", cookie: patient, raw: Buffer.from("%PDF-1.4\n<< /Launch /F (cmd.exe) >>") });
  assert.equal(refused.status, 422);
  assert.equal(await services.files.has(doc.id), false);
  assert.equal((await call(`/documents/${doc.id}/file`, { method: "PUT", cookie: patient, raw: Buffer.from("%PDF-1.4 clean bill") })).status, 200);
  const stored = (await call("/state", { cookie: patient })).json.data.snapshot.documents.find((d) => d.id === doc.id);
  assert.equal(stored.scan.status, "clean");
});

test("expert-review fee: due after intake, blocks expert review, paid by verified checkout or webhook, waivable", async () => {
  const patient = await signup("Pay Person");
  const staff = await staffLogin();
  const { caseId } = await newCase(patient);
  await ok("accept", act(staff, "intakeDecision", caseId, "Accepted", [], ""));
  let item = (await call("/state", { cookie: patient })).json.data.snapshot.cases.find((c) => c.id === caseId);
  assert.equal(item.payment.status, "due");
  assert.equal(item.payment.amount, 499);
  const order = await call("/payments/orders", { method: "POST", cookie: patient, body: { caseId } });
  assert.equal(order.status, 200, JSON.stringify(order.json));
  assert.equal(order.json.data.amount, 49900);
  const orderId = order.json.data.orderId;
  assert.equal((await call("/payments/verify", { method: "POST", cookie: patient, body: { orderId, paymentId: "pay_1", signature: "forged" } })).status, 400);
  // The webhook path (browser closed before returning): signed raw body.
  const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1", order_id: orderId, amount: 49900, status: "captured" } } } });
  assert.equal((await call("/payments/webhook", { method: "POST", raw, headers: { "content-type": "application/json", "x-razorpay-signature": "bad" } })).status, 400);
  const sig = createHmac("sha256", "test-webhook-secret").update(raw).digest("hex");
  assert.equal((await call("/payments/webhook", { method: "POST", raw, headers: { "content-type": "application/json", "x-razorpay-signature": sig } })).status, 200);
  item = (await call("/state", { cookie: patient })).json.data.snapshot.cases.find((c) => c.id === caseId);
  assert.equal(item.payment.status, "paid");
  // Checkout verification of the same payment is idempotent.
  const checkoutSig = createHmac("sha256", "test-key-secret").update(`${orderId}|pay_1`).digest("hex");
  assert.equal((await call("/payments/verify", { method: "POST", cookie: patient, body: { orderId, paymentId: "pay_1", signature: checkoutSig } })).json.data.result.ok, true);

  // A second case: staff cannot start the expert review until the fee is paid or waived.
  const { caseId: second } = await newCase(patient);
  await ok("accept 2", act(staff, "intakeDecision", second, "Accepted", [], ""));
  const { mutateStore } = await import("../../src/lib/engine/store-core.ts"); void mutateStore;
  await services.state.load().then(async (loaded) => { loaded.snapshot.cases.find((c) => c.id === second).status = "Under Automated Review"; await services.state.save(loaded.snapshot, loaded.rev); });
  assert.equal((await act(staff, "updateCaseStatus", second, "Expert Review", "Review", "")).json.data.result.ok, false);
  await ok("waive", act(staff, "waivePayment", { caseId: second, reason: "Hardship" }));
  await ok("expert review", act(staff, "updateCaseStatus", second, "Expert Review", "Review", ""));
});

test("STAFF_MFA_REQUIRED=false: staff who set up an authenticator sign in with just their password", async () => {
  const { totpAt } = await import("../src/services/totp.ts");
  const { env } = await import("../src/config/env.ts");
  assert.equal(env.staffMfaRequired, false);
  const email = "mfa-off@medaudit.example";
  await services.auth.createStaff({ name: "MFA Off", email, password: "long-staff-password" });
  const first = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  const cookie = cookieOf(first);
  const secret = (await call("/auth/mfa/setup", { method: "POST", cookie, body: {} })).json.data.secret;
  assert.equal((await call("/auth/mfa/verify", { method: "POST", cookie, body: { code: totpAt(secret, Math.floor(Date.now() / 30_000)) } })).status, 200);
  const again = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  assert.equal(again.status, 200);
  assert.equal(again.json.data.mfaRequired, undefined, "no code is asked for while the setting is off");
  assert.ok(cookieOf(again), "the password alone gives a session");
});
