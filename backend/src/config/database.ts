import mongoose from "mongoose";
import { env } from "./env.js";

let connectionPromise: Promise<typeof mongoose> | undefined;

export async function connectDatabase() {
  if (env.STORE === "memory") return mongoose;
  if (mongoose.connection.readyState === 1) return mongoose;
  if (!connectionPromise) {
    connectionPromise = mongoose.connect(env.MONGODB_URI as string, {
      serverSelectionTimeoutMS: 8_000,
      maxPoolSize: 10,
      autoIndex: env.NODE_ENV !== "production",
    }).catch((error: unknown) => {
      connectionPromise = undefined;
      throw error;
    });
  }
  return connectionPromise;
}

export async function disconnectDatabase() {
  connectionPromise = undefined;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}

export function isDatabaseConnected() {
  if (env.STORE === "memory") return true;
  return mongoose.connection.readyState === 1;
}
