import { app } from "./app.js";
import { connectDatabase, disconnectDatabase } from "./config/database.js";
import { env } from "./config/env.js";
import { getServices } from "./container.js";

async function start() {
  await connectDatabase();
  await getServices();
  const server = app.listen(env.PORT, () => {
    process.stdout.write(`MedAudit API listening on http://localhost:${env.PORT}\n`);
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    process.stdout.write(`Received ${signal}; shutting down gracefully\n`);
    server.close(() => {
      void disconnectDatabase().finally(() => {
        process.exitCode = 0;
      });
    });
    setTimeout(() => {
      process.stderr.write("Graceful shutdown timed out\n");
      process.exitCode = 1;
      server.closeAllConnections();
    }, 10_000).unref();
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

start().catch((error: unknown) => {
  process.stderr.write(`Unable to start MedAudit API: ${error instanceof Error ? error.message : "Unknown error"}\n`);
  process.exitCode = 1;
});
