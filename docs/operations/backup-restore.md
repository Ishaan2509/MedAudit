# Backup and restore runbook

**Data stores:** MongoDB Atlas (workflow state document, `files` (encrypted uploads), `appusers`, `reference_entries`, `jobs`, `notification_deliveries`, audit-chain collections). Code and configuration are in GitHub and Vercel.

## Backups
- Enable Atlas **Cloud Backup** with continuous backup (point-in-time restore) on the production cluster. Target: RPO ≤ 1 hour, RTO ≤ 4 hours.
- Snapshot schedule: hourly for 2 days, daily for 14 days, weekly for 8 weeks, monthly for 12 months.
- Uploaded files are encrypted with `FILE_ENCRYPTION_KEY`. Keep that key in a password manager with two named custodians. **A backup is useless without the key; losing the key loses every file.**
- `JWT_SECRET` also seals staff authenticator secrets; if it is rotated, staff must set up their authenticator app again.

## Quarterly restore test (record the result in the audit log)
1. In Atlas, restore the latest snapshot to a **new** temporary cluster (never over production).
2. Point a Vercel Preview deployment's `MONGODB_URI` at it, with the same `FILE_ENCRYPTION_KEY`.
3. Sign in as a staff test account; open three random cases; download one stored file; run Audit logs → Verify chain.
4. Record time taken and any problems, then delete the temporary cluster.

## Restore in an incident
1. Put up a service notice (Admin → Governance → Service notice, level “Outage”).
2. Choose the restore point just before the problem. Restore to a new cluster, verify as above.
3. Switch `MONGODB_URI` in Vercel Production to the restored cluster and redeploy.
4. Work that happened after the restore point is lost: list affected cases from the audit log and contact those patients.
5. Write up the incident (see incident-response.md).
