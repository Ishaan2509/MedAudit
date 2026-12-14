// Blog: admin-only management, scheduling, and that the public only ever sees published posts.
import test from "node:test";
import assert from "node:assert/strict";

process.env.STORE = "memory";
process.env.NODE_ENV = "test";
process.env.SEED_DEMO_DATA = "true";
process.env.JWT_SECRET = "test-secret-test-secret-test-secret-123";

const { buildServices, useServicesForTesting } = await import("../src/container.ts");
const sent = [];
const services = buildServices({ store: "memory", seedDemoData: true, mailer: { async send(message) { sent.push(message); } }, adminEmails: "Editor@Example.com" });
await services.runner.ensureInitialised();
await services.auth.ensureDemoUsers();
useServicesForTesting(services);
const { app, publicBlog } = await import("../src/app.ts");
const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api/v1`;
test.after(() => server.close());

async function call(path, { method = "GET", body, cookie, raw, type } = {}) {
  const res = await fetch(base + path, { method, headers: { ...(body ? { "content-type": "application/json" } : {}), ...(type ? { "content-type": type } : {}), ...(cookie ? { cookie } : {}) }, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const json = await res.clone().json().catch(() => ({}));
  return { status: res.status, json, res, cookie: res.headers.get("set-cookie")?.split(";")[0] };
}
const login = async (email) => (await call("/auth/login", { method: "POST", body: { email, password: "Demo@12345" } })).cookie;
const doc = (text) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
const draft = { title: "Reading a hospital bill", category: "Understanding your bill", excerpt: "Start with the line items.", content: doc("Check every line."), action: "draft" };

test("only the admin role can manage posts", async () => {
  for (const cookie of [undefined, await login("ananya.demo@example.com"), await login("mehra.demo@example.com")]) {
    const expected = cookie ? 403 : 401;
    assert.equal((await call("/blog/admin/posts", { cookie })).status, expected);
    assert.equal((await call("/blog/admin/posts", { method: "POST", body: draft, cookie })).status, expected);
    assert.equal((await call("/blog/admin/images", { method: "PUT", raw: "x", type: "image/png", cookie })).status, expected);
  }
  const admin = await login("admin.demo@example.com");
  assert.equal((await call("/blog/admin/posts", { cookie: admin })).status, 200);
  // The blog admin has no way into case data.
  assert.deepEqual((await call("/state", { cookie: admin })).json.data.snapshot.cases, []);
  assert.equal((await call("/admin/users", { cookie: admin })).status, 403);
  assert.equal((await call("/actions/runCaseAudit", { method: "POST", body: { args: ["MA-2026-1048"] }, cookie: admin })).status, 403);
});

test("drafts and scheduled posts stay private until their time", async () => {
  const admin = await login("admin.demo@example.com");
  const save = (body, id) => call(id ? `/blog/admin/posts/${id}` : "/blog/admin/posts", { method: id ? "PUT" : "POST", body, cookie: admin });
  const created = await save(draft);
  assert.equal(created.status, 201, JSON.stringify(created.json));
  const { id, slug } = created.json.data.post;
  assert.equal(slug, "reading-a-hospital-bill");
  assert.deepEqual(await publicBlog.list(), []);
  assert.equal(await publicBlog.get(slug), undefined);

  assert.equal((await save({ ...draft, action: "schedule", publishAt: "2001-01-01T00:00:00Z" }, id)).status, 400);
  const scheduled = await save({ ...draft, action: "schedule", publishAt: new Date(Date.now() + 1500).toISOString() }, id);
  assert.equal(scheduled.json.data.post.status, "scheduled");
  assert.equal(await publicBlog.get(slug), undefined);
  await new Promise((resolve) => setTimeout(resolve, 1700));
  // Nothing ran in between: the post is public because its time has passed.
  assert.equal((await publicBlog.get(slug)).title, draft.title);
  assert.equal((await publicBlog.list()).length, 1);

  // The published address survives a title change; unpublishing hides it again.
  const renamed = await save({ ...draft, title: "A new title", action: "publish" }, id);
  assert.equal(renamed.json.data.post.slug, slug);
  await save({ ...draft, action: "draft" }, id);
  assert.equal(await publicBlog.get(slug), undefined);
  assert.equal((await save({ ...draft, excerpt: "", action: "publish" }, id)).status, 400);
  assert.equal((await save(draft)).json.data.post.slug, `${slug}-2`);
  assert.equal((await call(`/blog/admin/posts/${id}`, { method: "DELETE", cookie: admin })).status, 200);
  assert.equal((await call(`/blog/admin/posts/${id}`, { cookie: admin })).status, 404);
});

test("content and images are cleaned", async () => {
  const admin = await login("admin.demo@example.com");
  const content = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "text", text: "click", marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }, { type: "bold" }] }] },
    { type: "image", attrs: { src: "data:image/svg+xml,<svg onload=alert(1)>" } },
    { type: "iframe", attrs: { src: "https://example.com" }, content: [{ type: "text", text: "kept text" }] },
  ] };
  const saved = (await call("/blog/admin/posts", { method: "POST", body: { ...draft, title: "Cleaning", content }, cookie: admin })).json.data.post.content;
  assert.ok(!JSON.stringify(saved).match(/javascript|svg|iframe/));
  assert.ok(JSON.stringify(saved).includes("kept text"));

  const svg = await call("/blog/admin/images", { method: "PUT", raw: "<svg/>", type: "image/svg+xml", cookie: admin });
  assert.equal(svg.status, 415);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
  const uploaded = await call("/blog/admin/images", { method: "PUT", raw: png, type: "image/png", cookie: admin });
  assert.equal(uploaded.status, 201);
  const served = await call(uploaded.json.data.url.replace("/api/v1", ""));
  assert.equal(served.status, 200);
  assert.equal(served.res.headers.get("content-type"), "image/png");
});

test("an ADMIN_EMAILS address becomes admin only after it is verified", async () => {
  const body = { name: "Editor", email: "editor@example.com", password: "long-enough-password" };
  await call("/auth/register", { method: "POST", body });
  const user = await services.auth.findUserByEmail(body.email);
  assert.equal(services.auth.sessionFor(user).user.role, "patient");
  await services.users.update(user.id, { emailVerified: true });
  const signedIn = await call("/auth/login", { method: "POST", body });
  assert.equal(signedIn.json.data.user.role, "admin");
});
