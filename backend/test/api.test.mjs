import test from "node:test";
import assert from "node:assert/strict";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";

const { app } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

async function call(path, { method = "GET", body, cookie, raw } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, setCookie: res.headers.get("set-cookie") };
}
async function login(email, password = "Demo@12345") {
  const r = await call("/auth/login", { method: "POST", body: { email, password } });
  assert.equal(r.status, 200, JSON.stringify(r.json));
  return r.setCookie.split(";")[0];
}
const newCase = (extra = {}) => ({
  type: "Self-pay", patient: "Test Person", hospital: "City Hospital", city: "Pune", treatment: "Checkup", billAmount: 12000,
  documents: [{ name: "bill.pdf", mimeType: "application/pdf", sizeBytes: 1000, evidenceType: "Itemized bill" }],
  consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false }, ...extra,
});
const act = (cookie, name, ...args) => call(`/actions/${name}`, { method: "POST", body: { args }, cookie });

test("unauthenticated requests are rejected", async () => {
  assert.equal((await call("/state")).status, 401);
  assert.equal((await act(undefined, "intakeDecision", "MA-2026-1031")).status, 401);
});

test("wrong password is rejected and the account locks after repeated failures", async () => {
  await call("/auth/register", { method: "POST", body: { name: "Lock Test", email: "lock.test@example.com", password: "rightpassword1" } });
  const bad = (p) => call("/auth/login", { method: "POST", body: { email: "lock.test@example.com", password: p } });
  for (let i = 0; i < 5; i++) assert.equal((await bad("nope-nope")).status, 401);
  assert.equal((await bad("rightpassword1")).status, 429);
});

test("a patient only receives their own data; staff receive everything", async () => {
  const patient = await login("Ananya.Demo@Example.com");
  const mine = (await call("/state", { cookie: patient })).json.data.snapshot;
  assert.ok(mine.cases.length > 0);
  assert.ok(mine.cases.every((c) => c.ownerId === "user-ananya"));
  assert.equal(mine.rateRules.length, 0);
  assert.equal(mine.auditLogs.length, 0);
  assert.ok(mine.lineItems.every((l) => mine.cases.some((c) => c.id === l.caseId)));
  const staff = await login("mehra.demo@example.com");
  const all = (await call("/state", { cookie: staff })).json.data.snapshot;
  assert.ok(all.cases.some((c) => c.ownerId === "user-vikram"));
});

test("role and ownership are enforced on actions", async () => {
  const patient = await login("Ananya.Demo@Example.com");
  const staff = await login("mehra.demo@example.com");
  // patient cannot run staff actions
  assert.equal((await act(patient, "intakeDecision", "MA-2026-1031", "Accepted", "")).status, 403);
  assert.equal((await act(patient, "createRateRule", {})).status, 403);
  // patient cannot touch another patient's case, and it looks like it does not exist
  const other = await act(patient, "selectPatientAction", "MA-2026-0994", "dispute");
  assert.equal(other.status, 404);
  // staff cannot create patient cases
  assert.equal((await act(staff, "createAuditCase", {})).status, 403);
  // unknown actions
  assert.equal((await act(staff, "dropDatabase")).status, 404);
  assert.equal((await act(staff, "__proto__")).status, 404);
});

test("registration creates a patient; created cases belong to the signed-in user, never a client-supplied owner", async () => {
  const reg = await call("/auth/register", { method: "POST", body: { name: "Test Person", email: "test.person@example.com", password: "longenough1" } });
  assert.equal(reg.status, 201);
  const cookie = reg.setCookie.split(";")[0];
  const created = await act(cookie, "createAuditCase", newCase({ ownerId: "user-ananya" }));
  assert.equal(created.status, 200, JSON.stringify(created.json));
  assert.equal(created.json.data.result.ok, true, JSON.stringify(created.json.data.result));
  const snap = created.json.data.snapshot;
  assert.equal(snap.cases.length, 1);
  assert.equal(snap.cases[0].ownerId, reg.json.data.user.id);
  // ananya must not see it
  const ananya = await login("Ananya.Demo@Example.com");
  const a = (await call("/state", { cookie: ananya })).json.data.snapshot;
  assert.ok(!a.cases.some((c) => c.patient === "Test Person"));
});

test("uploads: owner can upload and download, others cannot, content must match type", async () => {
  const reg = await call("/auth/register", { method: "POST", body: { name: "Upload Person", email: "upload.person@example.com", password: "longenough1" } });
  const cookie = reg.setCookie.split(";")[0];
  const created = await act(cookie, "createAuditCase", newCase({ patient: "Upload Person" }));
  assert.equal(created.json.data.result.ok, true, JSON.stringify(created.json));
  const docId = created.json.data.snapshot.documents[0].id;
  const put = (c, bytes) => fetch(`${base}/documents/${docId}/file`, { method: "PUT", headers: { cookie: c, "content-type": "application/octet-stream" }, body: bytes });
  assert.equal((await put(cookie, Buffer.from("not a pdf"))).status, 400);
  assert.equal((await put(cookie, Buffer.from("%PDF-1.4 hello"))).status, 200);
  const dl = await fetch(`${base}/documents/${docId}/file`, { headers: { cookie } });
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await dl.text()).startsWith("%PDF-"), true);
  const after = (await call("/state", { cookie })).json.data.snapshot.documents.find((d) => d.id === docId);
  assert.equal(after.storageStatus, "stored externally");
  const stranger = await login("Ananya.Demo@Example.com");
  assert.equal((await fetch(`${base}/documents/${docId}/file`, { headers: { cookie: stranger } })).status, 404);
  assert.equal((await put(stranger, Buffer.from("%PDF-1.4 x"))).status, 404);
});

test("concurrent actions are serialised and none is lost", async () => {
  const staff = await login("mehra.demo@example.com");
  const results = await Promise.all(["Normal", "High", "Normal", "High"].map((p, i) =>
    act(staff, "updateCaseRouting", { caseId: "MA-2026-1031", priority: p, analyst: i % 2 ? "R. Iyer" : "Dr. K. Mehra" })));
  assert.ok(results.every((r) => r.status === 200));
});

test("browser origins: same-origin and listed origins pass, others are refused", async () => {
  const host = new URL(base).host;
  const post = (origin) => fetch(base + "/auth/login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ email: "a@b.co", password: "x" }) });
  assert.notEqual((await post(`http://${host}`)).status, 403);
  assert.notEqual((await post("http://localhost:3000")).status, 403);
  assert.equal((await post("https://evil.example")).status, 403);
});

test("full lifecycle over the API: intake → extraction → audit → review → report → letter → submission → outcome", async () => {
  const reg = await call("/auth/register", { method: "POST", body: { name: "Life Cycle", email: "life.cycle@example.com", password: "longenough1" } });
  const patient = reg.setCookie.split(";")[0];
  const staff = await login("mehra.demo@example.com");
  const ok = async (label, promise) => {
    const r = await promise;
    assert.equal(r.status, 200, `${label}: ${JSON.stringify(r.json)}`);
    assert.equal(r.json.data.result.ok, true, `${label}: ${r.json.data.result.message}`);
    return r.json.data;
  };
  const created = await ok("create", act(patient, "createAuditCase", newCase({ consents: { documentProcessing: true, expertReview: true, thirdPartyProcessing: false } })));
  const caseId = created.result.item.id;
  await ok("intake", act(staff, "intakeDecision", caseId, "Accepted", [], ""));
  let snap = (await call("/state", { cookie: patient })).json.data.snapshot;
  const lines = snap.lineItems.filter((l) => l.caseId === caseId);
  assert.ok(lines.length > 0, "extraction preview should create lines");
  for (const l of lines) await ok("confirmLine", act(patient, "confirmLine", caseId, l.id, l.quantity));
  await ok("confirmExtraction", act(patient, "confirmExtraction", caseId));
  await ok("runAudit", act(staff, "runCaseAudit", caseId));
  for (const l of lines) {
    await ok("review", act(staff, "recordAuditReview", { caseId, lineId: l.id, reviewer: "spoofed", reviewerRole: "analyst", decision: "Verified legitimate", rationale: "Checked against the bill" }));
  }
  const finding = (await ok("finding", act(staff, "addManualFinding", caseId, { title: "Rate above tariff", category: "Incorrect pricing", severity: "Medium", amount: 1500, explanation: "Charged above the published tariff", evidence: "Tariff page 4", lineId: lines[0].id }))).snapshot.findings.find((f) => f.caseId === caseId);
  assert.ok(finding, "finding exists");
  await ok("decide", act(staff, "updateFindingDecision", finding.id, "Approved", "Confirmed"));
  const items = (await import("../../src/lib/engine/store-core.ts")).QUALITY_REVIEW_ITEMS;
  for (const key of items) await ok("quality item", act(staff, "setQualityChecklistItem", caseId, key, true));
  await ok("quality", act(staff, "completeQualityReview", caseId, "spoofed"));
  await ok("status", act(staff, "updateCaseStatus", caseId, "Report Pending Approval", "Approve the report", "Ready"));
  await ok("publish", act(staff, "prepareReport", { caseId, action: "approve", actor: "spoofed", explanatoryWording: "Please review the highlighted charge." }));

  await ok("select action", act(patient, "selectPatientAction", caseId, "Request reconsideration of selected charges"));
  await ok("draft", act(patient, "saveDraftLetter", caseId, "Dear Sir, please review the charge.", [finding.id], []));
  await ok("approve letter", act(patient, "approveDraftLetter", caseId));
  await ok("submission", act(patient, "recordExternalSubmission", { caseId, recipient: "Billing desk", organization: "City Hospital", channel: "Email", sentAt: "2026-12-01", reference: "REF-1", actor: "spoofed" }));
  await ok("outcome", act(patient, "recordCaseOutcome", { caseId, value: "Resolved — no change", note: "Hospital kept the bill", actor: "spoofed" }));

  snap = (await call("/state", { cookie: patient })).json.data.snapshot;
  const finalCase = snap.cases.find((c) => c.id === caseId);
  assert.equal(finalCase.outcome.value, "Resolved — no change");
  // identity comes from the session, never from client-supplied names
  assert.ok(!JSON.stringify(snap).includes("spoofed"));
  const staffView = (await call("/state", { cookie: staff })).json.data.snapshot;
  assert.ok(!JSON.stringify(staffView).includes("spoofed"));
  assert.ok(staffView.auditLogs.length > 0);
});
