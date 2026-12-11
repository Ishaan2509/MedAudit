import type { Services } from "../container.js";
import type { AuthUser } from "../../../src/lib/actions-meta.ts";
import { INSURANCE_DOCUMENT_TYPES, classifyByName } from "../../../src/lib/engine/documents-ext.ts";

export const SYSTEM_USER: AuthUser = { id: "system-document-service", name: "Document service", role: "staff" };

/** Sends the stored itemized bill(s) to the extraction service and records the proposed lines through the engine. */
export async function runExtraction(services: Services, caseId: string): Promise<{ ok: boolean; message: string }> {
  const { extractor, runner, files } = services;
  if (!extractor) return { ok: false, message: "Automated extraction is not switched on (EXTRACTION_MODE=ai). An analyst can enter the bill lines by hand." };
  const target = await runner.read((state) => {
    const item = state.cases.find((entry) => entry.id === caseId);
    if (!item) return undefined;
    return { status: item.status, bills: state.documents.filter((entry) => entry.caseId === caseId && entry.evidenceType?.trim().toLowerCase() === "itemized bill").map((entry) => ({ id: entry.id, name: entry.name })) };
  });
  if (!target) return { ok: false, message: "Case not found" };
  if (target.status !== "Documents Received") return { ok: false, message: "Extraction runs only after intake acceptance and before bill lines exist" };
  const bills = [];
  for (const bill of target.bills) {
    const stored = await files.get(bill.id);
    if (stored) bills.push({ documentId: bill.id, name: bill.name, mimeType: stored.mimeType, data: stored.data });
  }
  const missing = target.bills.length - bills.length;
  if (!bills.length) return record(services, caseId, "extraction", { ok: false, message: "The itemized bill file was not received by the server, so it cannot be read. Ask the patient to upload it again from the case page." });
  try {
    const result = await extractor.extract(bills);
    if (missing) result.warnings.push(`${missing} itemized bill file(s) were not received and were skipped`);
    if (!result.rows.length) return record(services, caseId, "extraction", { ok: false, message: `No bill lines could be read${result.warnings.length ? ` (${result.warnings.slice(0, 2).join("; ")})` : ""}. Retry, or enter the lines by hand.` });
    const outcome = await runner.runAction("applyExtraction", [{ caseId, source: "ai", model: result.model, actor: SYSTEM_USER.name, rows: result.rows, header: result.header, warnings: result.warnings }], SYSTEM_USER, { internal: true });
    return record(services, caseId, "extraction", { ok: outcome.body.ok, message: outcome.body.message, model: result.model });
  } catch (error) {
    return record(services, caseId, "extraction", { ok: false, message: `Automated reading of the bill failed: ${error instanceof Error ? error.message.slice(0, 300) : "unknown error"}. Click “Retry automated extraction”, or enter the lines by hand.` });
  }
}

/** Saves the outcome of an automated step on the case (staff see it and can retry) and passes it back to the caller. */
async function record<T extends { ok: boolean; message: string; linked?: number; pending?: number; model?: string }>(services: Services, caseId: string, kind: "extraction" | "supportingRead", result: T): Promise<T> {
  await services.runner.runAction("recordAutomationResult", [{ caseId, kind, ...result }], SYSTEM_USER, { internal: true });
  return result;
}

export function hasExpectedSignature(data: Buffer, mime: string) {
  if (mime === "application/pdf") return data.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime === "image/png") return data.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  return data[0] === 0xff && data[1] === 0xd8;
}

const EVENT_FOR_TYPE: Record<string, string> = {
  "prescription": "prescribed", "pharmacy issue record": "issued", "medication administration record (mar)": "administered",
  "lab report": "performed", "radiology report": "performed", "operative note": "performed", "operating theatre record": "performed",
  "session notes/logs": "performed", "transfusion record": "performed", "bed occupancy and transfer logs": "occupied",
};
const AUTO_ACCEPT_AT = 0.85;

/**
 * Reads every uploaded supporting record (anything other than the itemized bill) and links it to the bill lines it
 * supports. Strong matches are accepted; weaker ones wait as "pending" for an analyst. The model never decides an audit outcome.
 */
export async function runSupportingRead(services: Services, caseId: string): Promise<{ ok: boolean; message: string; linked?: number; pending?: number }> {
  const { reader, runner, files } = services;
  if (!reader) return { ok: false, message: "Automated reading is not switched on (EXTRACTION_MODE=ai). An analyst can link records by hand." };
  const view = await runner.read((state) => {
    const item = state.cases.find((entry) => entry.id === caseId);
    if (!item) return undefined;
    return {
      lines: state.lineItems.filter((line) => line.caseId === caseId).map((line) => ({ id: line.id, description: line.description })),
      docs: state.documents.filter((doc) => doc.caseId === caseId && (doc.evidenceType ?? "").trim() && (doc.evidenceType ?? "").trim().toLowerCase() !== "itemized bill").map((doc) => ({ id: doc.id, name: doc.name, evidenceType: String(doc.evidenceType), pageCount: doc.pageCount })),
    };
  });
  if (!view) return { ok: false, message: "Case not found" };
  if (!view.lines.length) return { ok: false, message: "Bill lines must be confirmed before records can be matched to them" };
  if (!view.docs.length) return record(services, caseId, "supportingRead", { ok: true, linked: 0, pending: 0, message: "No supporting records (discharge summary, lab, pharmacy …) were uploaded, so there was nothing to read." });
  let linked = 0, pending = 0; const notes: string[] = [];
  // Read the records side by side so the whole step fits in one request.
  const reads = await Promise.all(view.docs.map(async (doc) => {
    const stored = await files.get(doc.id);
    if (!stored) return { doc, missing: true as const };
    try {
      return { doc, read: await reader.readSupporting({ documentId: doc.id, name: doc.name, mimeType: stored.mimeType, data: stored.data, evidenceType: doc.evidenceType }, view.lines, 200_000) };
    } catch (error) {
      return { doc, error: error instanceof Error ? error.message.slice(0, 200) : "failed" };
    }
  }));
  for (const entry of reads) {
    const { doc } = entry;
    if ("missing" in entry) { notes.push(`${doc.name}: file not received — ask the patient to upload it again`); continue; }
    if ("error" in entry) { notes.push(`${doc.name}: ${entry.error}`); continue; }
    const read = entry.read;
    if (!read.readable) { notes.push(`${doc.name} could not be read`); continue; }
    for (const match of read.matches) {
      if (match.confidence < 0.5) continue;
      const accepted = match.confidence >= AUTO_ACCEPT_AT;
      const page = match.page && (!doc.pageCount || match.page <= doc.pageCount) ? match.page : undefined;
      const outcome = await runner.runAction("addEvidenceLink", [{
        caseId, lineId: match.lineId, documentId: doc.id, relationship: "supporting", evidenceType: doc.evidenceType,
        pageNumber: page, recordReference: match.reference ?? (page ? undefined : doc.name), extractedText: match.quote,
        matchReason: `Read automatically from ${doc.name}${match.reference ? ` (${match.reference})` : ""}; an analyst can reject this match.`,
        confidence: match.confidence, reviewStatus: accepted ? "accepted" : "pending",
        serviceEventType: EVENT_FOR_TYPE[doc.evidenceType.trim().toLowerCase()], actor: "Automated reading",
      }], SYSTEM_USER, { internal: true });
      if (outcome.body.ok) { if (accepted) linked++; else pending++; }
      else if (!notes.includes(outcome.body.message)) notes.push(outcome.body.message);
    }
  }
  const failedAll = reads.length > 0 && notes.length >= reads.length && linked + pending === 0;
  return record(services, caseId, "supportingRead", { ok: !failedAll, linked, pending, message: `${linked} record match(es) linked, ${pending} waiting for analyst review${notes.length ? `; ${notes.join("; ")}` : ""}.` });
}

/** FR-006: classify one uploaded document with the model; the file-name guess is recorded at upload time. */
export async function runClassification(services: Services, documentId: string): Promise<{ ok: boolean; message: string; retry?: boolean }> {
  const { classifier, files, runner } = services;
  if (!classifier) return { ok: true, message: "Model classification is not switched on" };
  const doc = await runner.read((state) => state.documents.find((item) => item.id === documentId));
  if (!doc) return { ok: false, message: "Document not found" };
  const stored = await files.get(documentId);
  if (!stored) return { ok: false, message: "File not stored" };
  try {
    const result = await classifier.classify({ documentId, name: doc.name, mimeType: stored.mimeType, data: stored.data, evidenceType: doc.evidenceType });
    const outcome = await runner.runAction("recordDocumentClassification", [{ documentId, predictedType: result.type, confidence: result.confidence, method: "model", model: result.model, note: result.note }], SYSTEM_USER, { internal: true });
    return { ok: outcome.body.ok, message: outcome.body.message };
  } catch (error) {
    return { ok: false, retry: true, message: `Classification failed: ${error instanceof Error ? error.message.slice(0, 200) : "unknown error"}` };
  }
}

/** File-name classification, recorded straight after upload so a mislabelled file is caught even without a model. */
export async function classifyByFileName(services: Services, documentId: string) {
  const doc = await services.runner.read((state) => state.documents.find((item) => item.id === documentId));
  if (!doc || doc.classification) return;
  const guess = classifyByName(doc.name);
  if (guess) await services.runner.runAction("recordDocumentClassification", [{ documentId, predictedType: guess.type, confidence: guess.confidence, method: "filename" }], SYSTEM_USER, { internal: true });
}

/** FR-020 / FR-022: read policy, preauthorization, settlement and rejection documents of an insured case. */
export async function runPolicyRead(services: Services, caseId: string): Promise<{ ok: boolean; message: string; retry?: boolean }> {
  const { policyReader, files, runner } = services;
  if (!policyReader) return { ok: true, message: "Automated policy reading is not switched on" };
  const docs = await runner.read((state) => state.documents.filter((doc) => doc.caseId === caseId && INSURANCE_DOCUMENT_TYPES.some((type) => type.toLowerCase() === (doc.evidenceType ?? "").trim().toLowerCase())).map((doc) => ({ id: doc.id, name: doc.name, evidenceType: doc.evidenceType })));
  if (!docs.length) return { ok: true, message: "No policy or claim documents were uploaded" };
  const loaded = [];
  for (const doc of docs.slice(0, 4)) {
    const stored = await files.get(doc.id);
    if (stored) loaded.push({ documentId: doc.id, name: doc.name, mimeType: stored.mimeType, data: stored.data, evidenceType: doc.evidenceType });
  }
  if (!loaded.length) return { ok: false, message: "The policy and claim files were not received by the server" };
  try {
    const reading = await policyReader.read(loaded);
    const outcome = await runner.runAction("recordPolicyReading", [{ ...reading, caseId, documentNames: loaded.map((doc) => doc.name) }], SYSTEM_USER, { internal: true });
    return { ok: outcome.body.ok, message: outcome.body.message };
  } catch (error) {
    return { ok: false, retry: true, message: `Reading the policy documents failed: ${error instanceof Error ? error.message.slice(0, 200) : "unknown error"}` };
  }
}

/** Connects job types to their work. Called once by the container. */
export function registerJobHandlers(services: Services) {
  services.jobs.register("extract-bill", async (job) => {
    const result = await runExtraction(services, job.caseId);
    return { ...result, retry: !result.ok && /busy|timed out|rate|failed/i.test(result.message) };
  });
  services.jobs.register("read-supporting", async (job) => runSupportingRead(services, job.caseId));
  services.jobs.register("classify-document", async (job) => runClassification(services, job.documentId ?? ""));
  services.jobs.register("read-policy", async (job) => runPolicyRead(services, job.caseId));
}
