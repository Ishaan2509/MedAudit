// Website CMS: admin roles, validation, what the public sees, public forms, and who can manage admins.
import test from "node:test";
import assert from "node:assert/strict";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";

const { buildServices, useServicesForTesting } = await import("../src/container.ts");
const services = buildServices({ store: "memory", seedDemoData: true, mailer: { async send() {} } });
await services.runner.ensureInitialised();
await services.auth.ensureDemoUsers();
useServicesForTesting(services);
const { app, publicSite } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

async function call(path, { method = "GET", body, cookie, headers = {} } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(cookie ? { cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.clone().json().catch(() => ({}));
  return { status: res.status, json, res, cookie: res.headers.get("set-cookie")?.split(";")[0] };
}
const login = async (email, password = "Demo@12345") => (await call("/auth/login", { method: "POST", body: { email, password } })).cookie;
const boss = () => login("admin.demo@example.com");
const addAdmin = async (email, adminRole) => {
  const made = await call("/site/admin/team", { method: "POST", cookie: await boss(), body: { email, name: "Test Admin", password: "a-long-password-1", adminRole } });
  assert.equal(made.status, 201, JSON.stringify(made.json));
  return login(email, "a-long-password-1");
};
const pdf = Buffer.from("%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF").toString("base64");

test("patients, staff and visitors cannot manage the website", async () => {
  for (const cookie of [undefined, await login("ananya.demo@example.com"), await login("mehra.demo@example.com")]) {
    const expected = cookie ? 403 : 401;
    for (const path of ["/site/admin/pages/home", "/site/admin/lists/faqs", "/site/admin/lists/jobs", "/site/admin/enquiries", "/site/admin/applications", "/site/admin/media", "/site/admin/team"]) assert.equal((await call(path, { cookie })).status, expected, path);
    assert.equal((await call("/site/admin/pages/home", { method: "PUT", cookie, body: { data: {} } })).status, expected);
  }
});

test("each admin role reaches only its own sections", async () => {
  const roles = { editor: ["pages/home", "lists/faqs", "media"], hr: ["lists/jobs", "applications"], support: ["enquiries"] };
  const all = ["pages/home", "lists/faqs", "lists/jobs", "applications", "enquiries", "media", "team"];
  for (const [role, allowed] of Object.entries(roles)) {
    const cookie = await addAdmin(`${role}@example.com`, role);
    for (const path of all) assert.equal((await call(`/site/admin/${path}`, { cookie })).status, allowed.includes(path) ? 200 : 403, `${role} ${path}`);
    assert.equal((await call("/blog/admin/posts", { cookie })).status, role === "editor" ? 200 : 403);
    assert.deepEqual((await call("/state", { cookie })).json.data.snapshot.cases, []);
  }
});

test("page edits are validated, go live at once, and do not overwrite someone else's", async () => {
  const cookie = await boss();
  const { page } = (await call("/site/admin/pages/home", { cookie })).json.data;
  assert.equal(page.data.heroHighlight, "second look.");
  const save = (data, seen) => call("/site/admin/pages/home", { method: "PUT", cookie, body: { data, seen } });
  const bad = await save({ ...page.data, videoUrl: "javascript:alert(1)", videoPoster: "http://insecure.example/x.png" });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error.message, /video/i);
  const saved = await save({ ...page.data, heroTitle: "New heading", injected: "<script>" });
  assert.equal(saved.status, 200, JSON.stringify(saved.json));
  const live = await publicSite.page("home");
  assert.equal(live.heroTitle, "New heading");
  assert.equal(live.injected, undefined);
  assert.equal((await save(page.data, "stale")).status, 409);
  await call("/site/admin/pages/home", { method: "DELETE", cookie });
  assert.equal((await publicSite.page("home")).heroTitle, "Your medical bill deserves a");
});

test("lists start with defaults, hide drafts and closed openings, and need consent to publish a testimonial", async () => {
  const cookie = await boss();
  const faqs = await publicSite.list("faqs");
  assert.equal(faqs.length, 13);
  const post = (list, data, published = true) => call(`/site/admin/lists/${list}`, { method: "POST", cookie, body: { data, published } });
  const quote = { name: "A. Example", kind: "Review", quote: "Clear report.", rating: "5" };
  assert.equal((await post("testimonials", quote)).status, 400);
  assert.equal((await post("testimonials", quote, false)).status, 201);
  assert.deepEqual(await publicSite.list("testimonials"), []);
  assert.equal((await post("testimonials", { ...quote, consent: true })).status, 201);
  assert.equal((await publicSite.list("testimonials")).length, 1);

  const job = { title: "Analyst", kind: "Full-time", location: "Pune", summary: "Review bills." };
  await post("jobs", { ...job, title: "Closed role", closingDate: "2001-01-01" });
  await post("jobs", job);
  assert.deepEqual((await publicSite.list("jobs")).map((item) => item.data.title), ["Analyst"]);

  // Deleting every default does not bring them back.
  for (const item of faqs) assert.equal((await call(`/site/admin/lists/faqs/${item.id}`, { method: "DELETE", cookie })).status, 200);
  assert.deepEqual(await publicSite.list("faqs"), []);
});

test("the contact form validates, ignores bots, limits repeats and lands in the inbox", async () => {
  const good = { name: "Visitor", email: "visitor@example.com", message: "Hello", consent: true };
  const send = (body, ip = "203.0.113.5") => call("/site/enquiries", { method: "POST", body, headers: { "x-forwarded-for": ip } });
  assert.equal((await send({ ...good, email: "nope" })).status, 400);
  assert.equal((await send({ ...good, consent: false })).status, 400);
  assert.equal((await send({ ...good, website: "http://spam" })).status, 201);
  for (let i = 0; i < 5; i++) assert.equal((await send(good)).status, 201);
  assert.equal((await send(good)).status, 429);
  assert.equal((await send(good, "203.0.113.6")).status, 201);
  const cookie = await boss();
  const { entries } = (await call("/site/admin/enquiries", { cookie })).json.data;
  assert.equal(entries.length, 6);
  assert.equal(entries[0].senderHash, undefined);
  const updated = await call(`/site/admin/enquiries/${entries[0].id}`, { method: "PUT", cookie, body: { status: "closed", note: "Replied" } });
  assert.equal(updated.json.data.entry.status, "closed");
});

test("job applications accept only a real PDF, keep the CV private and delete it with the application", async () => {
  const cookie = await boss();
  const job = (await publicSite.list("jobs"))[0];
  const apply = (extra) => call("/site/applications", { method: "POST", headers: { "x-forwarded-for": "198.51.100.1" }, body: { jobId: job.id, name: "Applicant", email: "a@example.com", phone: "123", consent: true, resume: { name: "cv.pdf", data: pdf }, ...extra } });
  assert.equal((await apply({ resume: { name: "cv.pdf", data: Buffer.from("MZ not a pdf").toString("base64") } })).status, 415);
  assert.equal((await apply({ resume: { name: "cv.pdf", data: Buffer.from("%PDF-1.4 /JavaScript (x)").toString("base64") } })).status, 422);
  assert.equal((await apply({ jobId: "jobs-missing" })).status, 404);
  assert.equal((await apply({})).status, 201);
  const [entry] = (await call("/site/admin/applications", { cookie })).json.data.entries;
  assert.equal((await call(`/site/admin/applications/${entry.id}/resume`)).status, 401);
  const file = await call(`/site/admin/applications/${entry.id}/resume`, { cookie });
  assert.equal(file.res.headers.get("content-type"), "application/pdf");
  assert.match(file.res.headers.get("content-disposition"), /attachment/);
  assert.equal((await call(`/site/admin/applications/${entry.id}`, { method: "DELETE", cookie })).status, 200);
  assert.equal(await services.files.has(entry.resume.fileId), false);
});

test("super admins manage access without locking themselves out or taking over an account silently", async () => {
  const cookie = await boss();
  const me = (await call("/auth/me", { cookie })).json.data.user;
  assert.equal(me.adminRole, "super");
  assert.equal((await call(`/site/admin/team/${me.id}`, { method: "DELETE", cookie })).status, 400);
  assert.equal((await call(`/site/admin/team/${me.id}`, { method: "PUT", cookie, body: { adminRole: "support" } })).status, 400);
  // An email that already belongs to a patient needs the explicit tick.
  assert.equal((await call("/site/admin/team", { method: "POST", cookie, body: { email: "vikram.demo@example.com", name: "V", password: "a-long-password-1", adminRole: "editor" } })).status, 409);
  assert.equal((await call("/site/admin/team", { method: "POST", cookie, body: { email: "vikram.demo@example.com", adminRole: "editor", existing: true } })).status, 201);
  assert.equal((await call("/site/admin/team", { method: "POST", cookie, body: { email: "short@example.com", name: "Short", password: "short", adminRole: "editor" } })).status, 400);
  const temp = await addAdmin("temp@example.com", "editor");
  const { admins } = (await call("/site/admin/team", { cookie })).json.data;
  await call(`/site/admin/team/${admins.find((a) => a.email === "temp@example.com").id}`, { method: "DELETE", cookie });
  assert.equal((await call("/site/admin/pages/home", { cookie: temp })).status, 401);
});
