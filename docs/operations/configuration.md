# Configuration for the PRD features

Set these in Vercel → Project → Settings → Environment Variables (Production, and Preview if you test there). Every feature is off or free until its variables are set. Never commit real values.

| Variable | Needed for | Notes |
|---|---|---|
| `CRON_SECRET` | Daily job (`/api/v1/cron/daily`, 00:30 UTC, in `vercel.json`) | Any long random string. Vercel Cron sends it automatically. Runs reminders, email delivery, retention purges and leftover document jobs. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Email case updates and reminders | Already used for sign-up emails. Messages only say that a case changed. |
| `STAFF_MFA_REQUIRED=true` | Authenticator app for every staff account | Staff set it up at their next sign-in. Admins can reset it on Users. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `EXPERT_REVIEW_FEE_INR` | Paid expert review | Start with test keys (`rzp_test_…`). Webhook URL: `https://www.medaudit.cv/api/v1/payments/webhook`, events `payment.captured` and `order.paid`. Without these, expert review is free. |
| `MALWARE_SCAN_URL`, `MALWARE_SCAN_TOKEN` | External malware scanner (optional) | For example a ClamAV REST service you host. Built-in PDF/image checks always run. If set and unreachable, uploads are refused (fail closed). |
| `NEXT_PUBLIC_FEATURE_ASSISTED_NEGOTIATION=true` | FR-029 assisted negotiation (pilot) | Leave off until operations and counsel approve the authorization text and process. |
| `ADMIN_EMAILS` | Blog administrators | Comma-separated emails. Each signs up (or uses Google) as usual and then lands on Blog management. The role has no access to cases. Use an address that is not a patient or staff account. |
| `JOBS_MODE` | Background processing | Leave unset. On Vercel jobs run after the response; elsewhere inline. |
