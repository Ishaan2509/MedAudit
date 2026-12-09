"use client";
// Shown when a document record exists but its file never reached the server (a dropped connection, a file over the
// size limit, a closed tab). The patient can send that file again without starting a new case.
import { useState } from "react";
import { AlertTriangle, Upload } from "lucide-react";
import { toast } from "sonner";
import type { AuditDocument } from "@/lib/services";
import { MAX_UPLOAD_MB, uploadDocumentFile } from "@/lib/remote";

const extension = (name: string) => name.toLowerCase().match(/\.(pdf|png|jpe?g)$/)?.[1]?.replace("jpeg", "jpg");

export function MissingFilesNotice({ documents }: { documents: AuditDocument[] }) {
  const missing = documents.filter((document) => document.source === "patient upload" && document.storageStatus !== "stored externally");
  const [busy, setBusy] = useState<string | null>(null);
  if (!missing.length) return null;
  const send = async (document: AuditDocument, file: File | undefined) => {
    if (!file) return;
    if (extension(file.name) !== extension(document.name)) { toast.error(`Choose a ${extension(document.name)?.toUpperCase() ?? "matching"} file — the same type as ${document.name}`); return; }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) { toast.error(`The file is larger than ${MAX_UPLOAD_MB} MB. Reduce its size (for example, scan at a lower resolution) and try again.`); return; }
    setBusy(document.id);
    const result = await uploadDocumentFile(document.id, file);
    setBusy(null);
    if (result.ok) toast.success(`${document.name} uploaded`); else toast.error(result.message ?? "The file could not be uploaded");
  };
  return <div role="alert" className="mt-4 rounded-xl border border-[#f1c4bf] bg-[#fdecea] p-4 text-sm text-[#7a271a]">
    <p className="flex items-center gap-2 font-semibold"><AlertTriangle size={16}/>{missing.length === 1 ? "One file did not reach us" : `${missing.length} files did not reach us`}</p>
    <p className="mt-1">{`We have the record but not the file itself, so it cannot be read or reviewed. Choose the same file again to upload it (PDF, JPG or PNG, up to ${MAX_UPLOAD_MB} MB).`}</p>
    <ul className="mt-3 space-y-2">{missing.map((document) => <li key={document.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/70 p-2">
      <span><b>{document.name}</b> <span className="text-xs">({document.evidenceType ?? document.type})</span></span>
      <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[#1e7a5f] px-3 py-1.5 text-xs font-semibold text-white ${busy ? "pointer-events-none opacity-60" : ""}`}><Upload size={14}/>{busy === document.id ? "Uploading…" : "Upload again"}<input type="file" className="sr-only" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(event) => { void send(document, event.target.files?.[0]); event.target.value = ""; }}/></label>
    </li>)}</ul>
  </div>;
}
