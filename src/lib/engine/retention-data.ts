import type { RetentionRule } from "./prd-types.ts";

// Default retention schedule (PRD §10.1). Admins change the numbers under Operations → Retention; counsel should confirm
// them before launch. Cases on legal hold are never purged.
export const DEFAULT_RETENTION_RULES: RetentionRule[] = [
  { id: "RET-CLOSED", category: "case files after closure", days: 730, active: true, description: "Uploaded files of resolved or closed cases are deleted this many days after closure. Two years covers the usual limitation period for a consumer complaint." },
  { id: "RET-DRAFT", category: "draft cases", days: 90, active: true, description: "Cases that were started but never submitted are deleted after this many days without activity." },
  { id: "RET-REJECTED", category: "intake-rejected cases", days: 180, active: true, description: "Files of cases rejected at intake (and not resubmitted) are deleted after this many days." },
  { id: "RET-TOMBSTONE", category: "deleted-case tombstones", days: 3650, active: true, description: "After a deletion, a record with no personal details (case number, dates, status) is kept for audit purposes for this many days." },
];
