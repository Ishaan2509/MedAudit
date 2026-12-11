# Security incident and personal-data breach response

Applies to any suspected unauthorised access to, loss of, or disclosure of patient data or credentials.

| Time | Action | Owner |
|---|---|---|
| 0–1 h | Contain: revoke leaked keys (Vercel env vars, Atlas user, Resend, Razorpay), rotate `JWT_SECRET` to sign everyone out, disable affected staff accounts. Put up a service notice if users are affected. | On-call engineer |
| 0–4 h | Preserve evidence: export Vercel runtime logs, Atlas access logs and the MedAudit audit log (Verify chain). Do not delete data. Place legal hold on affected cases. | Engineer + compliance |
| ≤ 6 h | **CERT-In**: report cyber incidents covered by the CERT-In directions of 28 April 2022 within 6 hours of noticing them (incident@cert-in.org.in). | Compliance lead |
| ≤ 72 h | **Data Protection Board / affected people**: notify as required by the DPDP Act 2023 and its rules in force at the time — what happened, what data, what we are doing, what they can do. Counsel confirms the current deadlines and format. | Compliance lead + counsel |
| ≤ 14 days | Root-cause review, fixes, and a short written report kept with the audit records. | Engineering lead |

Contacts and the decision log for each incident are kept outside the app (so they are available if the app is down).
