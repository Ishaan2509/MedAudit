import test from "node:test";
import assert from "node:assert/strict";
import { buildHealthPayload } from "../src/utils/health.ts";

test("readiness payload is healthy only when MongoDB is connected", () => {
  const now = new Date("2026-11-28T00:00:00.000Z");
  assert.deepEqual(buildHealthPayload(true, 12.9, now), {
    status: "ok",
    database: "connected",
    timestamp: "2026-11-28T00:00:00.000Z",
    uptimeSeconds: 12,
  });
  assert.deepEqual(buildHealthPayload(false, 0, now), {
    status: "degraded",
    database: "disconnected",
    timestamp: "2026-11-28T00:00:00.000Z",
    uptimeSeconds: 0,
  });
});
