import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `No route for ${req.method} ${req.path}`,
      requestId: res.locals.requestId,
    },
  });
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  // Do not return stack traces, Mongo errors, request bodies, or provider details to clients.
  const message = process.env.NODE_ENV === "development" && error instanceof Error
    ? error.message
    : "An unexpected server error occurred";
  res.status(500).json({
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message,
      requestId: res.locals.requestId,
    },
  });
};
