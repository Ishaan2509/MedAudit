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

const { buildServices, useServicesForTesting, ensureDemoReferences } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: true, extractor: fakeExtractor, extractionMode: "ai", classifier: fakeClassifier, policyReader: fakePolicyReader, reader: null, translator: null, fileKey: randomBytes(32), jobsMode: "inline" });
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
  const r = await call("/auth/register", { method: "POST", body: { name, email: `prd${++people}@example.com`, password: "long-enough-1" } });
  assert.equal(r.status, 201, JSON.stringify(r.json));
  return cookieOf(r);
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
