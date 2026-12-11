import { env } from "../config/env.js";

/**
 * Upload safety scan (PRD NFR-01). Built-in structural checks always run: PDFs must not carry scripts, auto-run
 * actions, launch commands, embedded files, forms with scripts or encryption; images must not hide other file types.
 * When MALWARE_SCAN_URL is set (for example a ClamAV REST service) the bytes are also sent there, and the upload is
 * refused if the scanner reports a threat or cannot be reached (fail closed). Files are never sent to public
 * multi-engine sites (that would share patients' records).
 */
export interface ScanResult { ok: boolean; engine: string; detail?: string; retry?: boolean }
export type Scanner = (data: Buffer, mimeType: string) => Promise<ScanResult>;

const PDF_DANGERS: Array<[RegExp, string]> = [
  [/\/JavaScript\b|\/JS\s*[(<\[]/, "contains JavaScript"],
  [/\/Launch\b/, "tries to launch a program"],
  [/\/EmbeddedFiles?\b/, "has files embedded inside it"],
  [/\/RichMedia\b/, "has embedded media content"],
  [/\/XFA\b/, "uses a scripted (XFA) form"],
  [/\/AA\s*<</, "has automatic actions"],
  [/\/SubmitForm\b|\/ImportData\b/, "sends or imports data"],
];

export function structuralScan(data: Buffer, mimeType: string): ScanResult {
  // latin1 keeps every byte as one character, so markers are found even inside binary streams.
  const text = data.toString("latin1");
  if (mimeType === "application/pdf") {
    if (/\/Encrypt\b/.test(text)) return { ok: false, engine: "built-in", detail: "The PDF is password-protected or encrypted. Save or print it as a normal PDF and upload that." };
    // Names in PDFs may be hex-escaped (/J#61vaScript) to hide them; decode #xx before matching.
    const decoded = text.replace(/#([0-9a-fA-F]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    for (const [pattern, why] of PDF_DANGERS) if (pattern.test(decoded)) return { ok: false, engine: "built-in", detail: `The PDF ${why}, which a bill or medical record does not need. Print it to a new PDF and upload that.` };
    return { ok: true, engine: "built-in" };
  }
  // Images: no second file type hidden after the image data (polyglots) and no markup.
  if (/<script|<\?php|<html/i.test(text)) return { ok: false, engine: "built-in", detail: "The image contains web code. Take a new photo or screenshot and upload that." };
  const tail = text.slice(16);
  if (/%PDF-|PK\x03\x04|MZ\x90\x00|\x7fELF/.test(tail)) return { ok: false, engine: "built-in", detail: "The image has another file hidden inside it. Take a new photo or screenshot and upload that." };
  return { ok: true, engine: "built-in" };
}

async function remoteScan(data: Buffer): Promise<ScanResult> {
  if (!env.MALWARE_SCAN_URL) return { ok: true, engine: "built-in" };
  try {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(data)]), "upload");
    const response = await fetch(env.MALWARE_SCAN_URL, { method: "POST", body: form, headers: env.MALWARE_SCAN_TOKEN ? { Authorization: `Bearer ${env.MALWARE_SCAN_TOKEN}` } : {}, signal: AbortSignal.timeout(30_000) });
    const body = await response.text();
    // Accepts common scanner replies: {"infected":true}, clamav-rest {"Status":"FOUND"}, or HTTP 406 for a threat.
    let infected = response.status === 406;
    try { const json = JSON.parse(body) as Record<string, unknown>; infected ||= json.infected === true || json.Status === "FOUND" || json.status === "FOUND" || json.isInfected === true; } catch { infected ||= /FOUND|infected/i.test(body) && !/not\s+infected|OK/i.test(body); }
    if (!response.ok && !infected) return { ok: false, retry: true, engine: "malware scanner", detail: "The safety scan is unavailable right now. Please try the upload again in a few minutes." };
    return infected ? { ok: false, engine: "malware scanner", detail: "The file was flagged by the malware scanner and was not stored." } : { ok: true, engine: "built-in + malware scanner" };
  } catch (error) {
    console.error(`[scan] ${error instanceof Error ? error.message : String(error)}`);
    return { ok: false, retry: true, engine: "malware scanner", detail: "The safety scan is unavailable right now. Please try the upload again in a few minutes." };
  }
}

export const scanUpload: Scanner = async (data, mimeType) => {
  const structural = structuralScan(data, mimeType);
  return structural.ok ? remoteScan(data) : structural;
};
