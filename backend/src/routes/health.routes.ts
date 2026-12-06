import { Router } from "express";
import { isDatabaseConnected } from "../config/database.js";
import { buildHealthPayload } from "../utils/health.js";

export const healthRouter = Router();

// Liveness checks only whether the process can serve requests.
healthRouter.get("/live", (_req, res) => {
  res.status(200).json({ data: { status: "ok", timestamp: new Date().toISOString() } });
});

// Readiness verifies the database dependency required by application APIs.
healthRouter.get("/", (_req, res) => {
  const payload = buildHealthPayload(isDatabaseConnected(), process.uptime());
  if (payload.status === "ok") {
    res.status(200).json({ data: payload });
    return;
  }
  res.status(503).json({
    error: {
      code: "DATABASE_UNAVAILABLE",
      message: "The API is running but the database is not ready",
      requestId: res.locals.requestId,
    },
  });
});
