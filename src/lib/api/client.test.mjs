import assert from "node:assert/strict";
import test from "node:test";
import { ApiClient } from "./client.ts";
import { ApiError } from "./errors.ts";

function response(status, body) {
  return new Response(body === undefined ? undefined : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

test("sends typed JSON requests with an in-memory bearer token", async () => {
  let request;
  const client = new ApiClient({
    baseUrl: "https://backend.invalid/",
    getAccessToken: () => "session-token",
    fetcher: async (url, init) => {
      request = { url, init };
      return response(200, { data: { id: "case-1" } });
    },
  });

  const result = await client.request("/v1/cases", { method: "POST", body: { patient: "Demo" } });
  assert.deepEqual(result, { id: "case-1" });
  assert.equal(request.url, "https://backend.invalid/v1/cases");
  assert.equal(request.init.headers.get("Authorization"), "Bearer session-token");
  assert.equal(request.init.headers.get("Content-Type"), "application/json");
  assert.equal(request.init.body, JSON.stringify({ patient: "Demo" }));
});

for (const [status, kind] of [
  [401, "unauthorized"], [403, "forbidden"], [404, "not_found"],
  [409, "conflict"], [422, "validation"], [500, "server"],
]) {
  test(`maps HTTP ${status} responses to ${kind} errors`, async () => {
    const client = new ApiClient({
      baseUrl: "https://backend.invalid",
      fetcher: async () => response(status, { error: { code: "TEST_ERROR", message: "Controlled error" } }),
    });
    await assert.rejects(client.request("/v1/cases"), (error) =>
      error instanceof ApiError && error.status === status && error.kind === kind && error.code === "TEST_ERROR",
    );
  });
}

test("rejects malformed success envelopes instead of returning success-shaped fallbacks", async () => {
  const client = new ApiClient({ baseUrl: "https://backend.invalid", fetcher: async () => response(200, { value: [] }) });
  await assert.rejects(client.request("/v1/cases"), (error) => error instanceof ApiError && error.code === "invalid_response");
});

test("requires a configured API base URL", async () => {
  const client = new ApiClient({ baseUrl: "" });
  await assert.rejects(client.request("/v1/cases"), (error) => error instanceof ApiError && error.kind === "configuration");
});

test("reports a request timeout as an explicit API error", async () => {
  const client = new ApiClient({
    baseUrl: "https://backend.invalid",
    timeoutMs: 5,
    fetcher: (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    }),
  });
  await assert.rejects(client.request("/v1/cases"), (error) => error instanceof ApiError && error.kind === "timeout");
});

test("sends multipart document uploads and reports upload progress", async () => {
  const PreviousXHR = globalThis.XMLHttpRequest;
  const progress = [];
  let sent;
  class ControlledXHR {
    upload = { onprogress: undefined };
    responseType = "";
    response;
    status = 202;
    onload;
    onerror;
    ontimeout;
    onabort;
    headers = {};
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    send(body) {
      sent = { method: this.method, url: this.url, headers: this.headers, body };
      this.response = { data: { id: "doc-1", status: "queued" } };
      this.upload.onprogress({ lengthComputable: true, loaded: 4, total: 8 });
      this.onload();
    }
    abort() { this.onabort(); }
  }
  globalThis.XMLHttpRequest = ControlledXHR;
  try {
    const client = new ApiClient({ baseUrl: "https://backend.invalid", getAccessToken: () => "memory-token" });
    const result = await client.upload(
      "/v1/cases/case-1/documents",
      new File(["bill"], "bill.pdf", { type: "application/pdf" }),
      { evidenceType: "Itemized bill" },
      (update) => progress.push(update),
    );
    assert.deepEqual(result, { id: "doc-1", status: "queued" });
    assert.equal(sent.method, "POST");
    assert.equal(sent.url, "https://backend.invalid/v1/cases/case-1/documents");
    assert.equal(sent.headers.Authorization, "Bearer memory-token");
    assert.ok(sent.body instanceof FormData);
    assert.equal(sent.body.get("evidenceType"), "Itemized bill");
    assert.deepEqual(progress, [{ loaded: 4, total: 8, percent: 50 }]);
  } finally {
    globalThis.XMLHttpRequest = PreviousXHR;
  }
});
