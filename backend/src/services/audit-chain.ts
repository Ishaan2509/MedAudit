import { createHash } from "node:crypto";
import type { CaseEvent, StoreSnapshot } from "../../../src/lib/engine/store-core.ts";

/**
 * Tamper-evident audit log (PRD FR-039, NFR-10). Every stored entry carries a SHA-256 hash over its own content and the
 * previous entry's hash, so editing, deleting or reordering any earlier entry breaks every later hash.
 * auditLogs are kept newest-first; the chain runs oldest → newest.
 */
const GENESIS = "0".repeat(64);
function entryHash(entry: CaseEvent, seq: number, prevHash: string) {
  const body = JSON.stringify([seq, prevHash, entry.id, entry.timestamp, entry.actor, entry.type, entry.title, entry.detail]);
  return createHash("sha256").update(body).digest("hex");
}

/** Seals entries added since the last save. Entries already sealed are never rewritten. */
export function sealAuditLogs(snapshot: StoreSnapshot): StoreSnapshot {
  const logs = snapshot.auditLogs;
  const firstSealed = logs.findIndex((entry) => entry.hash);
  // Unsealed entries are the newest ones (index 0..k-1). Before the first sealing, the whole legacy log is sealed once.
  const unsealedCount = firstSealed === -1 ? logs.length : firstSealed;
  if (!unsealedCount) return snapshot;
  let prev = firstSealed === -1 ? GENESIS : logs[firstSealed].hash!;
  let seq = firstSealed === -1 ? 0 : (logs[firstSealed].seq ?? 0);
  const sealed = [...logs];
  for (let index = unsealedCount - 1; index >= 0; index--) {
    seq += 1;
    const hash = entryHash(sealed[index], seq, prev);
    sealed[index] = { ...sealed[index], seq, prevHash: prev, hash };
    prev = hash;
  }
  return { ...snapshot, auditLogs: sealed };
}

export interface ChainReport { ok: boolean; entries: number; sealed: number; brokenAt?: { seq?: number; id: string; reason: string }; headHash?: string }

export function verifyAuditLogs(logs: CaseEvent[]): ChainReport {
  const firstSealed = logs.findIndex((entry) => entry.hash);
  const inserted = firstSealed === -1 ? undefined : logs.slice(firstSealed).find((entry) => !entry.hash);
  if (inserted) return { ok: false, entries: logs.length, sealed: logs.filter((entry) => entry.hash).length, brokenAt: { id: inserted.id, reason: "An unsealed entry was inserted among sealed entries" } };
  const ordered = [...logs].reverse().filter((entry) => entry.hash);
  let prev = GENESIS;
  let expectedSeq = 1;
  for (const entry of ordered) {
    if (entry.seq !== expectedSeq) return { ok: false, entries: logs.length, sealed: ordered.length, brokenAt: { seq: entry.seq, id: entry.id, reason: "An entry is missing or out of order" } };
    if (entry.prevHash !== prev) return { ok: false, entries: logs.length, sealed: ordered.length, brokenAt: { seq: entry.seq, id: entry.id, reason: "The link to the previous entry does not match" } };
    if (entryHash(entry, entry.seq, prev) !== entry.hash) return { ok: false, entries: logs.length, sealed: ordered.length, brokenAt: { seq: entry.seq, id: entry.id, reason: "The entry's content was changed after it was recorded" } };
    prev = entry.hash!;
    expectedSeq += 1;
  }
  return { ok: true, entries: logs.length, sealed: ordered.length, headHash: ordered.length ? prev : undefined };
}
