# Analytics, monitoring and reports

Each item works on its own: a setting left empty turns that item off and breaks nothing else.

| Checklist item | What the code does | Where |
|---|---|---|
| Google Analytics 4 | Loads the Google tag after a visitor clicks **Accept** on the cookie banner. Never loads on `/admin`. Ads features and Google signals are off. Visitors can change their answer with **Cookie choices** in the footer. | `src/components/Analytics.tsx`, `src/lib/analytics.ts` |
| Google Search Console | Adds the ownership meta tag and serves `/sitemap.xml` and `robots.txt`. | `src/app/layout.tsx`, `src/app/sitemap.ts`, [search.md](search.md) |
| Website traffic monitoring | GA4 records page views, including in-app navigation (Enhanced measurement, on by default). | GA4 → Reports → Acquisition / Engagement |
| User registration tracking | Sends a GA4 `sign_up` event with `method` = `email` or `google`. A Google sign-up is counted on the welcome page; the server adds `joined=google` only for brand-new accounts. | `src/lib/remote.ts`, `src/app/welcome/page.tsx` |
| Customer conversion tracking | Sends `generate_lead` (bill submitted), `purchase` (expert-review fee, in INR), `contact_submitted` and `feedback_submitted`. Events carry no names, emails or bill details. | `new-audit/page.tsx`, `PaymentPanel.tsx`, `ContactForm.tsx`, `CaseExtras.tsx` |
| Error monitoring | Every API error and every error in a visitor's browser is logged as an `[alert]` line and emailed to `ALERT_EMAILS`. The same error is emailed at most once every 30 minutes, and at most 20 alert emails go out an hour. Browsers send at most 5 reports per page, without query strings. | `backend/src/services/alerts.ts`, `src/instrumentation-client.ts`, `POST /api/v1/client-errors` |
| Uptime monitoring | `GET /api/v1/health` returns 200 when the API and the database are up and 503 when the database is down. `GET /api/v1/health/live` checks only the server. An outside service must check these. | `backend/src/routes/health.routes.ts` |
| Admin dashboard reports | **Metrics** (staff) has a **Growth** section: new accounts (Google or email), bills submitted, the share of new accounts that submitted a bill, fees paid and feedback, over 7, 30 or 90 days. It reads our own database, so visitors who declined cookies are counted too. | `src/components/prd/GrowthReport.tsx`, `GET /api/v1/admin/reports/acquisition?days=30` |
| Daily user acquisition reports | The daily cron (00:30 UTC, 06:00 India time) emails yesterday's figures and the last 7 days to `REPORT_EMAILS`. | `backend/src/services/acquisition-report.ts`, `dailyTasks` in `backend/src/routes/prd.routes.ts` |
| Customer feedback collection | Patients report problems in a case's **Feedback** tab. Once a report is published, they are asked for a 1–5 rating, once per case. Both appear in **Feedback** (staff) and in Metrics. | `src/components/CaseExtras.tsx`, `/admin/feedback` |

## Settings (Vercel → Project → Settings → Environment Variables)

| Variable | Example | For |
|---|---|---|
| `NEXT_PUBLIC_GA_ID` | `G-AB12CD34EF` | GA4 (redeploy after setting: it is built into the page) |
| `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION` | the `content` value of Google's meta tag | Search Console |
| `RESEND_API_KEY`, `EMAIL_FROM` | `Daavios <alerts@daavios.cv>` | all emails |
| `ALERT_EMAILS` | `dev@…,ops@…` | error alerts |
| `REPORT_EMAILS` | `founder@…,growth@…` | daily report |
| `CRON_SECRET` | `openssl rand -hex 32` | runs the daily job (Vercel sends it automatically) |
| `APP_URL` | `https://www.daavios.cv` | the link in the daily report |

## GA4 setup
1. analytics.google.com → Admin → Create property → Web data stream for `https://www.daavios.cv` → copy the Measurement ID.
2. Admin → Data display → Events: after the first events arrive (up to 24 hours), mark `sign_up`, `generate_lead` and `purchase` as **key events**.
3. Admin → Product links → Search Console links → link the verified `www.daavios.cv` property.
4. Admin → Data settings → Data retention: choose 14 months.

## Uptime monitor
In UptimeRobot or Better Stack, create an HTTP(S) monitor for `https://www.daavios.cv/api/v1/health`. Check every 5 minutes, alert on any status other than 200, and send alerts by email or SMS to the on-call person. Add a second monitor for `https://www.daavios.cv/` to watch the public site.

## Checking it works
- **Error alerts:** search the Vercel logs (Project → Logs) for `[alert]`. The daily job logs `[cron]` with an `acquisition-report` result (`sent to N address(es)` or why it was skipped).
- **GA4:** open the site, accept cookies, then check GA4 → Reports → Realtime. To check events one by one, use Admin → DebugView with the Google Tag Assistant extension.
