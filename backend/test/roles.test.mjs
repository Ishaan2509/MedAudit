// One email, several roles: granting and revoking roles, starting where the person left off, switching without signing out,
// keeping the session expiry, and the guards around second factors and account deletion.
import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "false";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
// A developer's own backend/.env may require the second factor; these tests choose it themselves.
process.env.STAFF_MFA_REQUIRED = "false";

const googleProfiles = new Map();
const fakeGoogle = {
  authorizeUrl: ({ redirectUri, state, codeChallenge }) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ redirect_uri: redirectUri, state, code_challenge: codeChallenge })}`,
  async exchange(input) { const profile = googleProfiles.get(input.code); if (!profile) throw new Error("invalid_grant"); return profile; },
};

const { buildServices, useServicesForTesting } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: false, google: fakeGoogle, extractionMode: "manual" });
await services.runner.ensureInitialised();
useServicesForTesting(services);
const { app } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

async function call(path, { method = "GET", body, cookie } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined, redirect: "manual" });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json, setCookie: res.headers.get("set-cookie"), location: res.headers.get("location") };
}
const sessionCookie = (r) => r.setCookie?.split(/,(?=\s*\w+=)/).map((part) => part.trim()).find((part) => part.startsWith("medaudit_session="))?.split(";")[0];
const tokenOfCookie = (cookie) => cookie.split("=")[1];
const PASSWORD = "a-long-password-1";
async function signUp(email, name = "Test Person") {
  const reg = await call("/auth/register", { method: "POST", body: { name, email, password: PASSWORD } });
  assert.equal(reg.status, 201);
  const login = await call("/auth/login", { method: "POST", body: { email, password: PASSWORD } });
  assert.equal(login.status, 200);
  return { cookie: sessionCookie(login), user: login.json.data.user };
}

test("an account holds one role until it is given more, and then lists them all", async () => {
  const { cookie, user } = await signUp("solo@example.com");
  assert.equal(user.role, "patient");
  assert.deepEqual(user.roles, ["patient"]);
  const me = await call("/auth/me", { cookie });
  assert.deepEqual(me.json.data.user.roles, ["patient"]);
});

test("granting a role to an existing email adds it to the same account instead of making a second one", async () => {
  const { user } = await signUp("both@example.com", "Dr. Both");
  const granted = await services.auth.createStaff({ email: "both@example.com", staffRole: "analyst" });
  assert.equal(granted.id, user.id, "same account");
  assert.deepEqual(granted.roles, ["patient", "staff"]);
  assert.equal((await services.users.list()).filter((u) => u.email === "both@example.com").length, 1);
  await assert.rejects(() => services.auth.createStaff({ email: "both@example.com" }), /already has the staff role/);
  // The patient password was kept: the person still signs in the same way.
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "both@example.com", password: PASSWORD } })).status, 200);
});

test("a brand-new staff account still needs a name and a 12-character password", async () => {
  await assert.rejects(() => services.auth.createStaff({ email: "new-staff@example.com", password: "long-enough-12!" }), /needs a name/);
  await assert.rejects(() => services.auth.createStaff({ name: "New Staff", email: "new-staff@example.com", password: "short" }), /at least 12/);
  const made = await services.auth.createStaff({ name: "New Staff", email: "new-staff@example.com", password: "long-enough-12!" });
  assert.deepEqual(made.roles, ["staff"]);
});

test("an unconfirmed email cannot be handed a staff or admin role", async () => {
  await services.users.create({ id: "user-unconfirmed", name: "Un Confirmed", role: "patient", email: "unconfirmed@example.com", emailKey: "unconfirmed@example.com", emailVerified: false, failedAttempts: 0, createdAt: Date.now() });
  await assert.rejects(() => services.auth.createAdmin({ email: "unconfirmed@example.com" }), /not confirmed/);
});

test("switching roles changes what the session may do, without signing in again", async () => {
  const { cookie } = await signUp("switch@example.com", "Switch Person");
  await services.auth.createStaff({ email: "switch@example.com", staffRole: "admin" });
  await services.auth.createAdmin({ email: "switch@example.com" });

  // As a patient: staff and blog-admin endpoints refuse, patient-only ones work.
  assert.equal((await call("/admin/jobs", { cookie })).status, 403);
  assert.equal((await call("/blog/admin/posts", { cookie })).status, 403);

  const toStaff = await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie });
  assert.equal(toStaff.status, 200);
  assert.equal(toStaff.json.data.user.role, "staff");
  assert.deepEqual(toStaff.json.data.user.roles, ["patient", "staff", "admin"]);
  assert.equal(toStaff.json.data.user.staffRole, "admin");
  const staffCookie = sessionCookie(toStaff);
  assert.ok(staffCookie, "a new session cookie is issued");
  assert.equal((await call("/admin/jobs", { cookie: staffCookie })).status, 200);
  assert.equal((await call("/blog/admin/posts", { cookie: staffCookie })).status, 403, "staff is not blog admin");
  assert.equal((await call("/auth/me", { cookie: staffCookie })).json.data.user.role, "staff");

  const toAdmin = await call("/auth/switch-role", { method: "POST", body: { role: "admin" }, cookie: staffCookie });
  assert.equal(toAdmin.json.data.user.role, "admin");
  assert.equal(toAdmin.json.data.user.staffRole, undefined, "the staff sub-role only applies while acting as staff");
  const adminCookie = sessionCookie(toAdmin);
  assert.equal((await call("/blog/admin/posts", { cookie: adminCookie })).status, 200);
  assert.equal((await call("/admin/jobs", { cookie: adminCookie })).status, 403);

  const back = await call("/auth/switch-role", { method: "POST", body: { role: "patient" }, cookie: adminCookie });
  assert.equal(back.json.data.user.role, "patient");
  assert.equal((await call("/admin/jobs", { cookie: sessionCookie(back) })).status, 403);
});

test("an account cannot switch to a role it does not hold, and signed-out visitors cannot switch at all", async () => {
  const { cookie } = await signUp("plain@example.com");
  const refused = await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie });
  assert.equal(refused.status, 403);
  assert.equal(refused.json.error.code, "ROLE_NOT_HELD");
  assert.equal((await call("/auth/me", { cookie })).json.data.user.role, "patient", "the session did not change");
  assert.equal((await call("/auth/switch-role", { method: "POST", body: { role: "patient" } })).status, 401);
  assert.equal((await call("/auth/switch-role", { method: "POST", body: { role: "owner" }, cookie })).status, 400);
});

test("switching keeps the original expiry, so it cannot be used to stay signed in longer", async () => {
  const { cookie } = await signUp("expiry@example.com");
  await services.auth.createStaff({ email: "expiry@example.com", staffRole: "analyst" });
  const switched = await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie });
  const before = jwt.decode(tokenOfCookie(cookie));
  const after = jwt.decode(tokenOfCookie(sessionCookie(switched)));
  assert.equal(after.exp, before.exp);
  assert.equal(after.r, "staff");
});

test("the next sign-in starts in the role the person last used", async () => {
  const { cookie } = await signUp("resume@example.com");
  await services.auth.createStaff({ email: "resume@example.com", staffRole: "analyst" });
  assert.equal((await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie })).status, 200);
  const again = await call("/auth/login", { method: "POST", body: { email: "resume@example.com", password: PASSWORD } });
  assert.equal(again.json.data.user.role, "staff");
  // Google sign-in lands in the same place.
  const code = "code-resume";
  googleProfiles.set(code, { sub: "google-resume", email: "resume@example.com", emailVerified: true, name: "Resume" });
  const start = await fetch(`${base}/auth/google`, { redirect: "manual" });
  const state = new URL(start.headers.get("location")).searchParams.get("state");
  const back = await fetch(`${base}/auth/google/callback?${new URLSearchParams({ code, state })}`, { redirect: "manual", headers: { cookie: start.headers.get("set-cookie").split(";")[0] } });
  assert.match(back.headers.get("location"), /\/admin\/dashboard$/);
});

test("tokens issued before roles existed still work and act as the main role", async () => {
  const { user } = await signUp("legacy@example.com");
  await services.auth.createStaff({ email: "legacy@example.com", staffRole: "analyst" });
  const legacyToken = jwt.sign({ sub: user.id }, process.env.JWT_SECRET, { expiresIn: 600, algorithm: "HS256" });
  const verified = await services.auth.verify(legacyToken);
  assert.equal(verified.role, "patient");
});

test("a role that is taken away stops working at once, even in a session that is using it", async () => {
  const { cookie } = await signUp("revoked@example.com");
  await services.auth.createStaff({ email: "revoked@example.com", staffRole: "analyst" });
  const staffCookie = sessionCookie(await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie }));
  assert.equal((await call("/admin/jobs", { cookie: staffCookie })).status, 200);
  const after = await services.auth.revokeRole("revoked@example.com", "staff");
  assert.deepEqual(after.roles, ["patient"]);
  const me = await call("/auth/me", { cookie: staffCookie });
  assert.equal(me.json.data.user.role, "patient", "falls back to a role the account still holds");
  assert.equal((await call("/admin/jobs", { cookie: staffCookie })).status, 403);
  await assert.rejects(() => services.auth.revokeRole("revoked@example.com", "patient"), /at least one role/);
});

test("revoking the main role promotes another one", async () => {
  await services.auth.createStaff({ name: "Main Staff", email: "promote@example.com", password: "long-enough-12!" });
  await services.auth.grantPatientRole("promote@example.com");
  const after = await services.auth.revokeRole("promote@example.com", "staff");
  assert.deepEqual(after.roles, ["patient"]);
  assert.equal(after.role, "patient");
  assert.equal((await services.auth.findUserByEmail("promote@example.com")).staffRole, undefined);
});

test("an account holding a staff role needs its second factor at sign-in, whichever role it starts in", async () => {
  await signUp("mfa@example.com");
  const plain = await services.users.findByEmail("mfa@example.com");
  assert.equal((await services.auth.mfaStatus(plain.id, true)).needed, false, "patient-only accounts are never asked");
  await services.auth.createStaff({ email: "mfa@example.com", staffRole: "analyst" });
  assert.equal((await services.auth.mfaStatus(plain.id, true)).needed, true);
  assert.equal((await services.auth.mfaStatus(plain.id, false)).needed, false, "not required and not enrolled: same as for staff today");
  const setup = await services.auth.startMfaSetup(plain.id);
  assert.ok(setup.secret);
  assert.equal((await services.auth.mfaStatus(plain.id, false)).enrolled, false, "enrolment finishes with the first correct code");
  const { totpAt } = await import("../src/services/totp.ts");
  await services.auth.verifyMfa(plain.id, totpAt(setup.secret, Math.floor(Date.now() / 30_000)));
  assert.deepEqual(await services.auth.mfaStatus(plain.id, false), { needed: false, enrolled: true }, "turned off: nobody is asked, even with an app set up");
  assert.deepEqual(await services.auth.mfaStatus(plain.id, true), { needed: true, enrolled: true }, "turned on: the app's code is asked for");
});

test("an account with another role cannot delete itself from the patient side", async () => {
  const { cookie } = await signUp("delete-me@example.com");
  await services.auth.createStaff({ email: "delete-me@example.com", staffRole: "analyst" });
  const refused = await call("/auth/me", { method: "DELETE", body: { confirm: "DELETE" }, cookie });
  assert.equal(refused.status, 403);
  assert.match(refused.json.error.message, /another|also has a staff/i);
  assert.ok(await services.auth.findUserByEmail("delete-me@example.com"), "the account is still there");
});

test("switching is recorded in the audit log", async () => {
  const { cookie } = await signUp("audited@example.com");
  await services.auth.createStaff({ email: "audited@example.com", staffRole: "admin" });
  const staffCookie = sessionCookie(await call("/auth/switch-role", { method: "POST", body: { role: "staff" }, cookie }));
  const state = await call("/state", { cookie: staffCookie });
  assert.equal(state.status, 200);
  assert.ok(state.json.data.snapshot.auditLogs.some((log) => log.title === "Role switched" && /patient → staff/.test(log.detail)));
});

test("the demo data includes one person with two roles to try this out", async () => {
  await services.auth.ensureDemoUsers();
  const login = await call("/auth/login", { method: "POST", body: { email: "multi.demo@example.com", password: "Demo@12345" } });
  assert.equal(login.status, 200);
  assert.deepEqual(login.json.data.user.roles, ["patient", "staff"]);
});
