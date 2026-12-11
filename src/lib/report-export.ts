// Standalone, printable audit report (PRD FR-018) used for the patient's download and the evidence pack.
// Pure function: no React, no browser APIs, so the server can build the same file for the evidence-pack ZIP.
import type { AuditCase, AuditDocument, AuditReportSnapshot } from "./engine/store-core.ts";
import { findingClass, FINDING_CLASS_NEXT_ACTION } from "./labels.ts";

const esc = (value: unknown) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const inr = (value: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(value);

export function renderReportHtml(input: { item: AuditCase; report: AuditReportSnapshot; documents: AuditDocument[]; generatedAt: string }) {
  const { item, report, documents } = input;
  const doc = (id: string) => documents.find((entry) => entry.id === id)?.name ?? "Source document";
  const confirmed = report.lines.filter((line) => line.review?.decision === "Confirmed discrepancy");
  const atIssue = confirmed.reduce((sum, line) => sum + (line.amountAtIssue ?? 0), 0);
  const findings = report.findings.filter((finding) => finding.status !== "Rejected");
  const row = (label: string, value: unknown) => `<tr><th>${esc(label)}</th><td>${esc(value)}</td></tr>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>MedAudit report ${esc(item.id)} v${report.version}</title>
<style>
body{font:14px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1f2a27;max-width:900px;margin:24px auto;padding:0 20px}
h1{font-size:24px;color:#164e40;margin:0 0 4px}h2{font-size:17px;color:#164e40;margin:28px 0 8px;border-bottom:1px solid #dce9df;padding-bottom:4px}
table{width:100%;border-collapse:collapse;margin:8px 0}th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #e8efeb;vertical-align:top}
th{width:34%;color:#56635e;font-weight:600}.muted{color:#56635e;font-size:12px}.box{border:1px solid #e9d4a7;background:#fffaf0;padding:12px;border-radius:8px}
.line{border:1px solid #e8efeb;border-radius:8px;padding:10px 12px;margin:10px 0}.tag{display:inline-block;background:#f0f8f4;border-radius:99px;padding:1px 10px;font-size:12px}
@media print{body{margin:0}.noprint{display:none}}
</style></head><body>
<p class="muted">MedAudit · Case ${esc(item.id)} · Report version ${report.version} · Approved by ${esc(report.approvedBy)} on ${esc(report.approvedAt)}</p>
<h1>Medical bill audit report</h1>
<p class="noprint muted">To save as PDF, use your browser's Print command and choose "Save as PDF".</p>
<h2>Case summary</h2>
<table>${row("Patient", item.patient)}${row("Hospital", item.hospital)}${row("City / state", [item.city, item.state].filter(Boolean).join(", "))}${row("Treatment", item.treatment)}${row("Case type", item.caseType)}${row("Bill amount (as declared)", inr(item.billAmount))}${row("Admission / discharge", `${item.admissionDate ?? "not recorded"} / ${item.dischargeDate ?? "not recorded"}`)}${row("Confirmed amount at issue", confirmed.length ? (atIssue > 0 ? inr(atIssue) : "Not quantified") : "No confirmed amount")}</table>
${item.caseType === "Interim hospital bill" ? `<p class="box"><b>Interim bill.</b> Results are provisional until the final invoice and supporting records exist.</p>` : ""}
${report.billTotalCheck ? `<p class="muted">Bill total check: ${esc(report.billTotalCheck.rationale)}</p>` : ""}
${report.explanatoryWording ? `<p>${esc(report.explanatoryWording)}</p>` : ""}
<h2>Reviewed bill lines</h2>
${report.lines.map((line) => `<div class="line"><b>${esc(line.description)}</b> <span class="tag">${esc(line.review?.decision ?? line.outcome ?? "Not reviewed")}</span>
<p class="muted">${esc(line.quantity)} × ${inr(line.unitRate)} · billed ${inr(line.amount)}${line.review?.decision === "Confirmed discrepancy" ? ` · amount at issue: ${line.amountAtIssue === undefined ? "not quantified" : inr(line.amountAtIssue)}` : ""}</p>
${line.review ? `<p>${esc(line.review.rationale)}</p><p class="muted">Reviewed by ${esc(line.review.reviewer)} (${esc(line.review.reviewerRole)}) on ${esc(line.review.timestamp)}</p>` : ""}
${line.checks.length ? `<p class="muted">Checks: ${line.checks.map((check) => `${esc(check.type)} → ${esc(check.outcome)} (rule ${esc(check.ruleId)} v${esc(check.ruleVersion)})`).join("; ")}</p>` : ""}
${line.evidence.length ? `<p class="muted">Sources: ${line.evidence.map((link) => `${esc(link.relationship)}: ${esc(doc(link.documentId))}${link.pageNumber ? `, page ${link.pageNumber}` : ""}${link.recordReference ? `, ${esc(link.recordReference)}` : ""}`).join("; ")}</p>` : ""}
</div>`).join("")}
${findings.length ? `<h2>Findings</h2>${findings.map((finding) => `<div class="line"><b>${esc(finding.title)}</b> <span class="tag">${esc(findingClass(finding))}</span> <span class="tag">${esc(finding.status)}</span><p>${esc(finding.explanation)}</p>${finding.amountAtIssue !== undefined ? `<p class="muted">Amount at issue: ${inr(finding.amountAtIssue)}</p>` : ""}${finding.evidence ? `<p class="muted">Evidence: ${esc(finding.evidence)}</p>` : ""}<p class="muted">Suggested next step: ${esc(FINDING_CLASS_NEXT_ACTION[findingClass(finding)])}</p></div>`).join("")}` : ""}
<h2>Documents on file</h2>
<table>${documents.map((document) => `<tr><td>${esc(document.name)}</td><td>${esc(document.evidenceType ?? document.type)}</td><td>${esc(document.date)}</td></tr>`).join("") || "<tr><td>No documents</td></tr>"}</table>
<h2>Limitations</h2>
<p class="box">Automated checks are aids to review, not determinations of clinical necessity, legal liability, fraud, coverage or guaranteed savings. Missing records are information gaps, not proof that a service was not performed. A price difference alone does not establish an error. This report is not legal advice. Only the patient decides whether to send any request, and the hospital or insurer decides the outcome.</p>
<p class="muted">Generated ${esc(input.generatedAt)} from the approved report snapshot (version ${report.version}).</p>
</body></html>`;
}
