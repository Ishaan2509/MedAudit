"use client";
// FR-006: shows the predicted document type and asks for confirmation when it differs or is uncertain.
import { act } from "@/lib/actions";
import { DOCUMENT_TYPES } from "@/lib/engine/documents-ext";
import type { AuditDocument } from "@/lib/engine/store-core";
import { useSession } from "@/lib/session";
import { show } from "./ui";

export function DocumentTypeCheck({ document, locked }: { document: AuditDocument; locked?: boolean }) {
  const session = useSession();
  const c = document.classification;
  if (!c) return null;
  if (!c.needsConfirmation) {
    return c.confirmedType ? <p className="mt-1 text-xs text-[#718079]">Type confirmed by {c.confirmedBy}</p>
      : <p className="mt-1 text-xs text-[#718079]">Looks like: {c.predictedType} ({c.method === "model" ? `${Math.round(c.confidence * 100)}% confidence` : "from the file name"})</p>;
  }
  const chosen = document.evidenceType ?? document.type;
  return <form className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-[#fffaf0] p-2 text-xs text-[#80611f]" onSubmit={async (event) => {
    event.preventDefault();
    const type = String(new FormData(event.currentTarget).get("type") ?? "");
    show(await act.confirmDocumentType({ documentId: document.id, type, actor: session?.name ?? "Patient", actorId: session?.userId, role: session?.role === "staff" ? "staff" : "patient" }));
  }}>
    <span role="status">Uploaded as “{chosen}”, but it looks like “{c.predictedType}”{c.method === "model" ? ` (${Math.round(c.confidence * 100)}% confidence)` : ""}. Which is it?</span>
    <select name="type" aria-label="Document type" defaultValue={c.predictedType} className="h-8 rounded border border-[#e9d4a7] bg-white px-2">{DOCUMENT_TYPES.map((type) => <option key={type}>{type}</option>)}</select>
    <button disabled={locked} className="h-8 rounded bg-[#1e7a5f] px-3 font-semibold text-white disabled:opacity-50">Confirm</button>
  </form>;
}
