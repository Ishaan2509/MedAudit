# Retention schedule

Applied nightly by the scheduler (Admin → Governance → Retention & legal hold). Values can be changed there; every change is audit-logged.

| Data | Kept for | Then |
|---|---|---|
| Case files and records after a case is Resolved / Closed | 730 days | Deleted; tombstone kept |
| Cases started but never submitted (Draft) | 90 days without activity | Deleted |
| Cases rejected at intake | 180 days | Deleted |
| Tombstones (case number, type, dates, status; no personal details) | 3,650 days | Removed |
| Patient-requested case deletion | Immediately | Files and records deleted; tombstone kept |
| Account deletion | Immediately | All owned cases deleted, then the account |
| Backups (Atlas) | Per backup-restore.md (≤ 12 months) | Expire automatically |
| Background job records | 30 days | Expire automatically |
| Email delivery log | 120 days | Expires automatically |

**Legal hold** stops scheduled and requested deletion while a dispute, complaint or legal request is open. Release it as soon as it is no longer needed.
