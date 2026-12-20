// One account per email, email verification and password reset through Resend (faked), Google users adding a password,
// and first-sign-in language choice.
import test from "node:test";
import assert from "node:assert/strict";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "false";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";
process.env.APP_URL = "https://app.example.test";

const googleProfiles = new Map();
const fakeGoogle = {
  authorizeUrl: ({ redirectUri, state, codeChallenge }) => `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ redirect_uri: redirectUri, state, code_challenge: codeChallenge })}`,
  async exchange(input) { const profile = googleProfiles.get(input.code); if (!profile) throw new Error("invalid_grant"); return profile; },
};
const outbox = [];
let failMail = false;
const fakeMailer = { async send(message) { if (failMail) throw new Error("Resend responded 403: domain not verified"); outbox.push(message); } };

const { buildServices, useServicesForTesting } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: false, google: fakeGoogle, mailer: fakeMailer, extractionMode: "manual" });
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
const linkIn = (message) => message.text.match(/https?:\/\/\S+/)[0];
async function googleSignIn(profile) {
  const start = await fetch(`${base}/auth/google`, { redirect: "manual" });
  const to = new URL(start.headers.get("location"));
  const code = `code-${Math.random()}`;
  googleProfiles.set(code, profile);
  const back = await fetch(`${base}/auth/google/callback?${new URLSearchParams({ code, state: to.searchParams.get("state") })}`, { redirect: "manual", headers: { cookie: start.headers.get("set-cookie").split(";")[0] } });
  return { location: back.headers.get("location"), setCookie: back.headers.get("set-cookie") };
}

test("options say email is on; sign-up sends a Resend email and does not sign the person in until the link is opened", async () => {
  assert.equal((await call("/auth/options")).json.data.email, true);
  const reg = await call("/auth/register", { method: "POST", body: { name: "Asha Rao", email: "asha@example.com", password: "long-enough-1" } });
  assert.equal(reg.status, 201);
  assert.deepEqual(reg.json.data, { needsVerification: true, emailSent: true, email: "asha@example.com" });
  assert.ok(!sessionCookie(reg), "no session before the email is confirmed");
  assert.equal(outbox.length, 1);
  assert.equal(outbox[0].to, "asha@example.com");
  assert.match(outbox[0].subject, /Confirm/);
  const blocked = await call("/auth/login", { method: "POST", body: { email: "asha@example.com", password: "long-enough-1" } });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.json.error.code, "EMAIL_NOT_VERIFIED");
  // a wrong password does not reveal whether the account is verified
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "asha@example.com", password: "wrong-password" } })).status, 401);
  const confirm = await call(new URL(linkIn(outbox[0])).pathname.replace("/api/v1", "") + new URL(linkIn(outbox[0])).search);
  assert.equal(confirm.status, 302);
  assert.equal(confirm.location, "https://app.example.test/login?verified=1");
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "asha@example.com", password: "long-enough-1" } })).status, 200);
  assert.equal((await call("/auth/verify-email?token=garbage")).location, "https://app.example.test/login?error=link-expired");
});

test("resend: same reply for unknown and known addresses, one email per minute", async () => {
  await call("/auth/register", { method: "POST", body: { name: "Ravi K", email: "ravi@example.com", password: "long-enough-1" } });
  const before = outbox.length;
  assert.deepEqual((await call("/auth/resend-verification", { method: "POST", body: { email: "nobody@example.com" } })).json, { data: { ok: true } });
  assert.deepEqual((await call("/auth/resend-verification", { method: "POST", body: { email: "ravi@example.com" } })).json, { data: { ok: true } });
  assert.equal(outbox.length, before, "cooldown: the sign-up email was just sent");
});

test("a failed send does not break sign-up and is reported as not sent", async () => {
  failMail = true;
  const reg = await call("/auth/register", { method: "POST", body: { name: "Mina S", email: "mina@example.com", password: "long-enough-1" } });
  failMail = false;
  assert.equal(reg.status, 201);
  assert.equal(reg.json.data.emailSent, false);
});

test("one account per email: Gmail dots, +tags and letter case all mean the same mailbox", async () => {
  const first = await call("/auth/register", { method: "POST", body: { name: "Gina", email: "gina.test@gmail.com", password: "long-enough-1" } });
  assert.equal(first.status, 201);
  for (const variant of ["ginatest@gmail.com", "Gina.Test+bills@gmail.com", "gina.test@googlemail.com", "GINA.TEST@GMAIL.COM"]) {
    const dup = await call("/auth/register", { method: "POST", body: { name: "Gina Again", email: variant, password: "long-enough-1" } });
    assert.equal(dup.status, 409, variant);
    assert.equal(dup.json.error.code, "EMAIL_TAKEN");
  }
  assert.equal((await services.users.list()).filter((user) => user.emailKey === "ginatest@gmail.com").length, 1);
});

test("signing up by email and then using Google with that email gives ONE account (unverified password is dropped)", async () => {
  await call("/auth/register", { method: "POST", body: { name: "Squatter Plan", email: "victim@gmail.com", password: "attacker-knows-this" } });
  const g = await googleSignIn({ sub: "g-victim", email: "Victim@gmail.com", emailVerified: true, name: "Real Owner" });
  assert.equal(g.location, "https://app.example.test/welcome?next=%2Fdashboard");
  const accounts = (await services.users.list()).filter((user) => user.emailKey === "victim@gmail.com");
  assert.equal(accounts.length, 1, "the same mailbox did not get a second account");
  assert.equal(accounts[0].googleSub, "g-victim");
  assert.equal(accounts[0].emailVerified, true);
  assert.equal(accounts[0].passwordHash, undefined, "the password typed by whoever registered first no longer works");
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "victim@gmail.com", password: "attacker-knows-this" } })).status, 401);
});

test("a verified password account that later uses Google keeps its password and its cases", async () => {
  const reg = await call("/auth/register", { method: "POST", body: { name: "Both Ways", email: "both@example.com", password: "long-enough-1" } });
  await call(new URL(linkIn(outbox.at(-1))).pathname.replace("/api/v1", "") + new URL(linkIn(outbox.at(-1))).search);
  const id = (await services.users.findByEmail("both@example.com")).id;
  const g = await googleSignIn({ sub: "g-both", email: "both@example.com", emailVerified: true, name: "Both Ways" });
  assert.ok(sessionCookie(g));
  assert.equal((await services.users.findByEmail("both@example.com")).id, id);
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "both@example.com", password: "long-enough-1" } })).status, 200);
  assert.equal(reg.status, 201);
});

test("Google sign-up: language and password are asked for, a password can be set once, then email sign-in works", async () => {
  const g = await googleSignIn({ sub: "g-new", email: "newbie@example.com", emailVerified: true, name: "New Bie" });
  const cookie = sessionCookie(g);
  const me = (await call("/auth/me", { cookie })).json.data;
  assert.deepEqual(me.onboarding, { language: true, password: true });
  assert.equal(me.preferences.language, undefined);
  assert.equal((await call("/auth/set-password", { method: "POST", cookie, body: { password: "short" } })).status, 400);
  assert.equal((await call("/auth/set-password", { method: "POST", cookie, body: { password: "my-new-password-1" } })).status, 200);
  assert.equal((await call("/auth/set-password", { method: "POST", cookie, body: { password: "another-password-2" } })).status, 409, "an existing password is changed only through the reset email");
  assert.equal((await call("/auth/me/preferences", { method: "PUT", cookie, body: { language: "Hindi", email: true } })).status, 200);
  assert.deepEqual((await call("/auth/me", { cookie })).json.data.onboarding, { language: false, password: false });
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "newbie@example.com", password: "my-new-password-1" } })).status, 200);
  const again = await googleSignIn({ sub: "g-new", email: "newbie@example.com", emailVerified: true, name: "New Bie" });
  assert.equal(again.location, "https://app.example.test/dashboard", "onboarding is not repeated");
  assert.equal((await call("/auth/set-password", { method: "POST", body: { password: "my-new-password-1" } })).status, 401);
});

test("password reset: single-use link, works for Google-only accounts, same reply for unknown addresses", async () => {
  const before = outbox.length;
  assert.equal((await call("/auth/forgot-password", { method: "POST", body: { email: "ghost@example.com" } })).status, 200);
  assert.equal(outbox.length, before);
  assert.equal((await call("/auth/forgot-password", { method: "POST", body: { email: "both@example.com" } })).status, 200);
  assert.equal(outbox.length, before + 1);
  const message = outbox.at(-1);
  assert.equal(message.to, "both@example.com");
  const token = new URL(linkIn(message)).searchParams.get("token");
  assert.equal(new URL(linkIn(message)).pathname, "/reset-password");
  assert.equal((await call("/auth/reset-password", { method: "POST", body: { token, password: "short" } })).status, 400);
  assert.equal((await call("/auth/reset-password", { method: "POST", body: { token, password: "brand-new-pass-9" } })).status, 200);
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "both@example.com", password: "brand-new-pass-9" } })).status, 200);
  assert.equal((await call("/auth/login", { method: "POST", body: { email: "both@example.com", password: "long-enough-1" } })).status, 401);
  const reuse = await call("/auth/reset-password", { method: "POST", body: { token, password: "another-pass-77" } });
  assert.equal(reuse.status, 400, "the link stops working once used");
  // the emailed tokens are not sessions
  assert.equal((await call("/state", { cookie: `medaudit_session=${token}` })).status, 401);
});

test("supporting-record reading keeps only valid, bounded matches", async () => {
  const { parseSupportingJson } = await import("../src/services/extraction.ts");
  const out = parseSupportingJson(JSON.stringify({ readable: true, matches: [
    { lineId: "LINE-01", page: 2, reference: "ACC-9", quote: "x".repeat(400), confidence: 1.7 },
    { lineId: "LINE-99", confidence: 0.9 },
    { lineId: "LINE-02", confidence: "high" },
    { lineId: "LINE-02", page: -3, confidence: 0.6 },
  ] }), new Set(["LINE-01", "LINE-02"]));
  assert.equal(out.readable, true);
  assert.equal(out.matches.length, 2);
  assert.equal(out.matches[0].confidence, 1);
  assert.equal(out.matches[0].quote.length, 160);
  assert.equal(out.matches[1].page, undefined);
  assert.throws(() => parseSupportingJson(undefined, new Set()));
});

test("Gemini fallbacks: busy models are retried on the next model, retired ones skipped, bad input stops", async () => {
  const { classifyGeminiError, getGeminiModels, DEFAULT_FALLBACK_MODELS } = await import("../src/providers/gemini/client.ts");
  assert.deepEqual(getGeminiModels("gemini-3.5-flash-lite", undefined), ["gemini-3.5-flash-lite", ...DEFAULT_FALLBACK_MODELS]);
  assert.deepEqual(getGeminiModels("gemini-3.6-flash", "gemini-3.6-flash, gemini-3.7-flash"), ["gemini-3.6-flash", "gemini-3.7-flash"]);
  assert.deepEqual(getGeminiModels("gemini-3.5-flash", "none"), ["gemini-3.5-flash"]);
  assert.equal(classifyGeminiError(Object.assign(new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand"}}'), { status: 503 })), "retry");
  assert.equal(classifyGeminiError(Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 429 })), "retry");
  assert.equal(classifyGeminiError(new DOMException("The operation was aborted due to timeout", "TimeoutError")), "retry");
  assert.equal(classifyGeminiError(Object.assign(new Error("models/gemini-2.5-flash is no longer available to new users"), { status: 404 })), "next-model");
  assert.equal(classifyGeminiError(Object.assign(new Error("Request contains an invalid argument"), { status: 400 })), "fatal");
});

test("app Google sign-in: a one-time code goes back to the app, and only the app that started it can redeem it", async () => {
  const { createHash, randomBytes } = await import("node:crypto");
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const run = async (redirect) => {
    const start = await fetch(`${base}/auth/google?${new URLSearchParams({ app: redirect, challenge })}`, { redirect: "manual" });
    if (!start.headers.get("location").startsWith("https://accounts.google.com")) return { location: start.headers.get("location") };
    const code = `code-${Math.random()}`;
    googleProfiles.set(code, { sub: "g-app", email: "appuser@example.com", emailVerified: true, name: "App User" });
    const state = new URL(start.headers.get("location")).searchParams.get("state");
    const back = await fetch(`${base}/auth/google/callback?${new URLSearchParams({ code, state })}`, { redirect: "manual", headers: { cookie: start.headers.get("set-cookie").split(";")[0] } });
    return { location: back.headers.get("location"), setCookie: back.headers.get("set-cookie") };
  };
  assert.equal((await run("https://evil.example/steal")).location, "https://app.example.test/login?error=google-failed");
  const back = await run("daavios://google");
  assert.ok(back.location.startsWith("daavios://google?code="));
  assert.ok(!sessionCookie(back), "the browser itself is not signed in");
  const code = new URL(back.location).searchParams.get("code");
  const redeem = (body) => call("/auth/google/app", { method: "POST", body });
  assert.equal((await redeem({ code, verifier: "x".repeat(43) })).status, 400);
  const ok = await redeem({ code, verifier });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.data.user.name, "App User");
  assert.ok(sessionCookie(ok));
  assert.equal((await redeem({ code, verifier })).status, 400, "a code works once");
  assert.equal((await call("/auth/me", { cookie: `medaudit_session=${code}` })).status, 401, "a code is not a session");
});

test("app Google sign-in: staff with an authenticator get the second-step token, not a code, and the app finishes with their 6-digit code", async (t) => {
  const { createHash, randomBytes } = await import("node:crypto");
  const { totpAt } = await import("../src/services/totp.ts");
  const email = "staff-app-google@example.com";
  await services.auth.createStaff({ name: "Staff App", email, password: "long-staff-password" });
  // Enrol an authenticator the way staff do on the site (password sign-in, setup, first code).
  const first = await call("/auth/login", { method: "POST", body: { email, password: "long-staff-password" } });
  const cookie = sessionCookie(first);
  const secret = (await call("/auth/mfa/setup", { method: "POST", cookie, body: {} })).json.data.secret;
  const step = Math.floor(Date.now() / 30_000);
  assert.equal((await call("/auth/mfa/verify", { method: "POST", cookie, body: { code: totpAt(secret, step) } })).status, 200);

  // From here on the setting is on (STAFF_MFA_REQUIRED=true): an account with an app must enter its code.
  const { env } = await import("../src/config/env.ts");
  env.staffMfaRequired = true;
  t.after(() => { env.staffMfaRequired = false; });
  const challenge = createHash("sha256").update(randomBytes(32).toString("base64url")).digest("base64url");
  const start = await fetch(`${base}/auth/google?${new URLSearchParams({ app: "daavios://google", challenge })}`, { redirect: "manual" });
  const code = `code-${Math.random()}`;
  googleProfiles.set(code, { sub: "g-staff-app", email, emailVerified: true, name: "Staff App" });
  const state = new URL(start.headers.get("location")).searchParams.get("state");
  const back = await fetch(`${base}/auth/google/callback?${new URLSearchParams({ code, state })}`, { redirect: "manual", headers: { cookie: start.headers.get("set-cookie").split(";")[0] } });
  const to = new URL(back.headers.get("location"));
  assert.equal(`${to.protocol}//${to.host}`, "daavios://google");
  assert.equal(to.searchParams.get("enrolled"), "1");
  assert.equal(to.searchParams.get("code"), null, "no sign-in code is handed out before the second step");
  assert.ok(!sessionCookie({ setCookie: back.headers.get("set-cookie") }), "the browser itself is not signed in");
  const token = to.searchParams.get("mfa");
  assert.equal((await call("/auth/mfa/verify", { method: "POST", body: { mfaToken: token, code: "000000" } })).status, 401, "a wrong code is refused");
  const ok = await call("/auth/mfa/verify", { method: "POST", body: { mfaToken: token, code: totpAt(secret, step + 1) } });
  assert.equal(ok.status, 200, JSON.stringify(ok.json));
  assert.ok(sessionCookie(ok));
});

test("“keep me signed in” makes the session last 30 days; otherwise 8 hours", async () => {
  const before = outbox.length;
  assert.equal((await call("/auth/register", { method: "POST", body: { name: "Keep Me", email: "keep@example.com", password: "long-enough-1" } })).status, 201);
  const link = new URL(linkIn(outbox[before]));
  assert.equal((await call(link.pathname.replace("/api/v1", "") + link.search)).status, 302);
  const maxAge = (r) => Number(r.setCookie?.match(/medaudit_session=[^;]*;[^,]*?Max-Age=(\d+)/i)?.[1]);
  const short = await call("/auth/login", { method: "POST", body: { email: "keep@example.com", password: "long-enough-1" } });
  assert.equal(short.status, 200);
  assert.equal(maxAge(short), 8 * 60 * 60);
  const long = await call("/auth/login", { method: "POST", body: { email: "keep@example.com", password: "long-enough-1", remember: true } });
  assert.equal(long.status, 200);
  assert.equal(maxAge(long), 30 * 24 * 60 * 60);
  // the 30-day token itself is accepted
  assert.equal((await call("/auth/me", { cookie: sessionCookie(long) })).status, 200);
  // Google: the choice travels through the sign-in round trip
  const start = await fetch(`${base}/auth/google?remember=1`, { redirect: "manual" });
  const to = new URL(start.headers.get("location"));
  const code = `code-keep-${Math.random()}`;
  googleProfiles.set(code, { sub: "g-keep", email: "keep@example.com", emailVerified: true, name: "Keep Me" });
  const back = await fetch(`${base}/auth/google/callback?state=${to.searchParams.get("state")}&code=${code}`, { redirect: "manual", headers: { cookie: start.headers.get("set-cookie").split(";")[0] } });
  assert.equal(maxAge({ setCookie: back.headers.get("set-cookie") }), 30 * 24 * 60 * 60);
});
