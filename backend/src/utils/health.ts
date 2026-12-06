export interface HealthPayload {
  status: "ok" | "degraded";
  database: "connected" | "disconnected";
  timestamp: string;
  uptimeSeconds: number;
}

export function buildHealthPayload(databaseConnected: boolean, uptimeSeconds: number, now = new Date()): HealthPayload {
  return {
    status: databaseConnected ? "ok" : "degraded",
    database: databaseConnected ? "connected" : "disconnected",
    timestamp: now.toISOString(),
    uptimeSeconds: Math.max(0, Math.floor(uptimeSeconds)),
  };
}
