import {
  EMPTY_SNAPSHOT, configureEngine, getSeedSnapshot, getSnapshot, hasCaseAccess, setSnapshot,
  type StoreSnapshot,
} from "../../../src/lib/engine/store-core.ts";
import { sealAuditLogs } from "./audit-chain.ts";
import { localActions, type ActionName } from "../../../src/lib/actions-local.ts";
import { ACTION_META, type AuthUser } from "../../../src/lib/actions-meta.ts";
import type { StateStore } from "../store/state-store.ts";

/**
 * Runs the real workflow engine (the same code the browser demo uses) against the database snapshot.
 * The engine keeps its state in module-level variables, so requests inside ONE process are serialised by a mutex,
 * and across processes by compare-and-set on `rev`.
 */
/** Runs before an action with the loaded snapshot (the server uses it to refresh reference entries the engine reads). */
export type PrepareHook = (action: string, snapshot: StoreSnapshot) => Promise<void>;
export interface ActionOutcome { status: number; body: { ok: boolean; message: string; [key: string]: unknown } }

const MAX_RETRIES = 6;

export class EngineRunner {
  private chain: Promise<unknown> = Promise.resolve();
  private prepare?: PrepareHook;
  /** Installed by the container once all services exist. */
  setPrepareHook(hook: PrepareHook) { this.prepare = hook; }
  constructor(private readonly store: StateStore, options: { maxUploadBytes: number; seedDemoData: boolean; demoExtraction?: boolean }) {
    configureEngine({ persistLocal: false, maxUploadBytes: options.maxUploadBytes, emptyServerSnapshot: true, demoExtraction: options.demoExtraction ?? true });
    this.seedDemoData = options.seedDemoData;
  }
  private readonly seedDemoData: boolean;

  private exclusive<T>(job: () => Promise<T>): Promise<T> {
    const run = this.chain.then(job, job);
    this.chain = run.catch(() => undefined);
    return run;
  }

  /** Load the current state and expose it through the engine. */
  private async loadInto(): Promise<{ rev: number | undefined }> {
    const loaded = await this.store.load();
    if (loaded) { setSnapshot(structuredClone(loaded.snapshot)); return { rev: loaded.rev }; }
    setSnapshot(this.seedDemoData ? getSeedSnapshot() : structuredClone(EMPTY_SNAPSHOT));
    return { rev: undefined };
  }

  /** Read-only view of the current state. */
  read<T>(view: (snapshot: StoreSnapshot) => T): Promise<T> {
    return this.exclusive(async () => { await this.loadInto(); return view(getSnapshot()); });
  }

  /** Flag a document as having its bytes stored (the engine itself only records metadata). */
  markDocumentStored(documentId: string, scan?: { status: "clean" | "rejected" | "not scanned"; engine: string; at: string; detail?: string }): Promise<void> {
    return this.exclusive(async () => {
      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const { rev } = await this.loadInto();
        const next = structuredClone(getSnapshot());
        const doc = next.documents.find((item) => item.id === documentId);
        if (!doc || (doc.storageStatus === "stored externally" && !scan)) return;
        doc.storageStatus = "stored externally";
        if (scan) doc.scan = scan;
        if (await this.store.save(sealAuditLogs(next), rev)) return;
      }
      throw new Error("Could not record that the file was stored; please retry the upload");
    });
  }

  /** Make sure the database has a state document (idempotent). */
  async ensureInitialised() {
    await this.exclusive(async () => {
      const { rev } = await this.loadInto();
      if (rev === undefined) await this.store.save(sealAuditLogs(getSnapshot()), undefined);
    });
  }

  /** Replace the stored state with fresh demo data (used by the seed script and tests). */
  async resetToSeed() {
    await this.exclusive(async () => {
      const loaded = await this.store.load();
      await this.store.save(sealAuditLogs(getSeedSnapshot()), loaded?.rev);
    });
  }

  /** `internal: true` is only passed by server routes that have done their own checks (never from POST /actions). */
  runAction(name: string, rawArgs: unknown, user: AuthUser, options: { internal?: boolean } = {}): Promise<ActionOutcome> {
    return this.exclusive(async () => {
      if (!Object.prototype.hasOwnProperty.call(localActions, name)) return fail(404, "Unknown action");
      const action = name as ActionName;
      const meta = ACTION_META[action];
      if (meta.internal && !options.internal) return fail(404, "Unknown action");
      if (!options.internal && !meta.roles.includes(user.role)) return fail(403, "Your account is not allowed to perform this action");
      if (!Array.isArray(rawArgs) || rawArgs.length > 8) return fail(400, "Action arguments must be an array");

      for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
        const { rev } = await this.loadInto();
        if (this.prepare) { await this.prepare(action, getSnapshot()); }
        const snapshot = getSnapshot();

        if (user.role === "patient") {
          const denied = ownershipError(meta, rawArgs, snapshot, user);
          if (denied) return denied;
        }
        // Internal calls come from server routes that build the identity fields themselves.
        const args = meta.inject && !options.internal ? meta.inject(rawArgs, user) : rawArgs;
        let result: unknown;
        try {
          result = (localActions[action] as (...a: unknown[]) => unknown)(...args);
        } catch (error) {
          return fail(400, error instanceof Error ? error.message : "The action could not be completed");
        }
        const after = getSnapshot();
        if (after !== snapshot) {
          const saved = await this.store.save(sealAuditLogs(after), rev);
          if (!saved) continue; // someone else wrote first — reload and replay
        }
        const body = (result && typeof result === "object" ? result : { ok: true, message: "Done" }) as ActionOutcome["body"];
        return { status: 200, body };
      }
      return fail(409, "The case was changed by someone else at the same time. Please try again.");
    });
  }
}

function fail(status: number, message: string): ActionOutcome { return { status, body: { ok: false, message } }; }

/**
 * A patient may only act on cases they own, or hold an active caregiver grant for (FR-004); owner-only actions (consent,
 * caregiver access) exclude caregivers. Unknown cases look exactly like someone else's case (no existence leak).
 */
function ownershipError(meta: (typeof ACTION_META)[ActionName], args: unknown[], snapshot: StoreSnapshot, user: AuthUser): ActionOutcome | undefined {
  const denied = fail(404, "Case not found");
  const allowed = (item: StoreSnapshot["cases"][number] | undefined) => !!item && (meta.ownerOnly ? item.ownerId === user.id : hasCaseAccess(item, user.id));
  const caseId = meta.caseId?.(args);
  if (meta.caseId) {
    const item = snapshot.cases.find((entry) => entry.id === caseId);
    if (!allowed(item)) return denied;
  }
  const versionId = meta.versionId?.(args);
  if (meta.versionId) {
    const version = snapshot.billVersions.find((entry) => entry.id === versionId);
    const item = version && snapshot.cases.find((entry) => entry.id === version.caseId);
    if (!allowed(item)) return denied;
  }
  if (meta.findingId) {
    const finding = snapshot.findings.find((entry) => entry.id === meta.findingId?.(args));
    const item = finding && snapshot.cases.find((entry) => entry.id === finding.caseId);
    if (!allowed(item)) return denied;
  }
  const notificationId = meta.notificationId?.(args);
  if (meta.notificationId) {
    const note = snapshot.notifications.find((entry) => entry.id === notificationId);
    if (!note || note.recipientId !== user.id) return denied;
  }
  return undefined;
}
