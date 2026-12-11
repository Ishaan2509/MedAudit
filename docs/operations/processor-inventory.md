# Data processor inventory

| Processor | Purpose | Data shared | Location | Configured by |
|---|---|---|---|---|
| Vercel | Hosting, serverless functions, logs, cron | All request data in transit; runtime logs (no document contents logged) | Region per project settings (check `bom1` / Mumbai availability) | `vercel.json` |
| MongoDB Atlas | Database, encrypted file storage, backups | All case data; files encrypted with our key | Cluster region (choose Mumbai) | `MONGODB_URI` |
| Google (Gemini API) | Reading bills, classifying documents, reading policies, translation | Uploaded documents and text, only for cases with document-processing consent | Google Cloud | `GEMINI_API_KEY` |
| Google (OAuth) | “Continue with Google” sign-in | Name, email, Google account id | Google | `GOOGLE_CLIENT_ID` |
| Resend | Account and case-update emails | Email address, first name, case number (no medical details) | US | `RESEND_API_KEY` |
| Razorpay | Expert-review fee | Order amount and case number; payment details entered on Razorpay only | India | `RAZORPAY_*` |
| Malware scanner (optional) | Upload scanning | Uploaded file bytes | Self-hosted (recommended) | `MALWARE_SCAN_URL` |

Before adding a processor: record purpose, data, location, contract/DPA, and update the privacy policy. Review this table every six months.
