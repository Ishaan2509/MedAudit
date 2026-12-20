import type { ErrorRequestHandler, RequestHandler } from "express";
import { raiseAlert } from "../services/alerts.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `No route for ${req.method} ${req.path}`,
      requestId: res.locals.requestId,
    },
  });
};

export const errorHandler: ErrorRequestHandler = async (error: unknown, _req, res, _next) => {
  // Log enough to diagnose (never the request body), and do not return stack traces, Mongo errors or provider details.
  console.error(`[error] ${res.locals.requestId ?? "-"} ${_req.method} ${_req.path}: ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}`);
  // Email the people in ALERT_EMAILS (rate-limited, so usually instant). Awaited because a serverless function can be
  // frozen as soon as the response is sent, which would drop the email.
  await raiseAlert({ source: "server", message: error instanceof Error ? `${error.name}: ${error.message}` : String(error), where: `${_req.method} ${_req.path}`, requestId: res.locals.requestId, stack: error instanceof Error ? error.stack : undefined });
  const message = process.env.NODE_ENV === "development" && error instanceof Error
    ? error.message
    : "An unexpected server error occurred";
  if (res.headersSent) return;
  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message,
      requestId: res.locals.requestId,
    },
  });
};
