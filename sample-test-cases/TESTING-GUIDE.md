# End-to-end test: patient case → staff review → published report

All documents in this folder are fictional ("Asterwood General Hospital", Rohan Verma, Kavita Nair) and are marked as sample documents.

| Set | Files | Bill total to enter | What should happen |
|---|---|---|---|
| A, with discrepancies | `set-A-with-discrepancies/itemized-bill.pdf`, `discharge-summary.pdf` | **114110** | CT scan billed twice (duplicate candidate). Ceftriaxone line 6 × ₹450 = ₹2,700 but billed ₹4,500 (arithmetic error, ₹1,800). |
| B, clean | `set-B-clean/itemized-bill.pdf`, `discharge-summary.pdf` | **19730** | Every line adds up, no repeats, line total matches the bill total. |

## 0. Create the staff account (once)

Run from the project folder. `backend/.env` must hold the **same `MONGODB_URI` as Vercel**, otherwise the account is created in a different database.

```bash
STAFF_NAME="Test Analyst" STAFF_EMAIL="analyst@yourdomain.com" STAFF_PASSWORD="choose-12+chars" npm run seed --prefix backend -- --staff
```

- Password: at least 12 characters.
- Use an email that is **different** from the one you will use as the patient. Google sign-in links to any existing account with the same email.
- Do **not** run `npm run seed` without `-- --staff`. That resets the database to the demo cases.

## 1. Patient: create the case

1. Open the app in a normal window and sign in as the patient: **Continue with Google**, or **New here? Create an account** with email + password.
2. **New Audit** in the sidebar.
3. Audit type: **Self-pay hospital bill** → Continue.
4. Patient and hospital details:

   | Field | Set A | Set B |
   |---|---|---|
   | Patient name | Rohan Verma | Kavita Nair |
   | Hospital name | Asterwood General Hospital | Asterwood General Hospital |
   | Hospital city | Pune | Pune |
   | State | Maharashtra | Maharashtra |
   | Admission / discharge | 2026-11-12 / 2026-11-16 | 2026-11-20 / 2026-11-23 |
   | Payment status | Not paid yet | Not paid yet |
   | Treatment | Laparoscopic appendectomy | Dengue fever – medical management |
   | Bill amount (INR) | 114110 | 19730 |

5. Insurance: nothing to fill for self-pay → Continue.
6. Documents: choose both PDFs from the set's folder. Set `itemized-bill.pdf` to **Itemized bill** and `discharge-summary.pdf` to **Discharge summary**.
7. Consent: tick **all three** boxes. The second one (analyst review) is needed, or staff cannot publish a report.
8. Review → **Submit audit**. Status: *Submitted / Intake Pending*.

## 2. Staff: intake

1. Sign out, then sign in with the staff email + password. Staff land on the admin dashboard.
2. **Intake queue** → open the new case → check the details and that two documents are listed.
3. Click **Accept for processing**. This starts automatic bill reading (Gemini). After a few seconds the case moves to *Needs User Confirmation*.
   If reading fails, the message says why. Retry from the case.

## 3. Patient: confirm the bill lines

1. Sign in as the patient → open the case → **Review extracted bill lines**.
2. Compare each row with the PDF.
   - Rows marked *Needs confirmation*: check the quantity and click **Confirm**.
   - Do not change Set A's ceftriaxone quantity. Leave it at **6** so the bill is tested as printed.
3. Click **Continue to audit checks**. Status: *Under Automated Review*.

## 4. Staff: run checks and review

1. Staff → **Case management** → open the case (Analyst workbench) → **Run evidence checks**. Status: *Expert Review*.
2. What the automated outcomes should show:
   - **Set A**
     - Both CT scan lines: *Potential discrepancy* (duplicate candidate).
     - Inj. Ceftriaxone: *Confirmed discrepancy*, ₹1,800 at issue.
     - Every other line: *Insufficient evidence*.
   - **Set B**
     - No *Confirmed* or *Potential* outcomes; lines show *Insufficient evidence*.
     - Bill total check reconciles.
   - *Insufficient evidence* on clean lines is expected. The engine never calls a line legitimate from the bill alone; it needs supporting records (lab report, radiology report and so on) linked to each line. The human review below is where the analyst decides.
3. For **every** line: select it → **Human review** → pick a decision, role **Analyst**, write a rationale → **Save human review**.
   - **Set A**
     - CT scan, line 3: *Verified legitimate*. "Discharge summary records one contrast CT on 2026-11-12."
     - CT scan, line 4: *Confirmed discrepancy*. "Same CT, date, code and amount billed twice; only one scan recorded." Enter **8500** in **Amount at issue (₹)**. The checks only rated this line a potential discrepancy, so they calculated no amount and the reviewer must supply one (for a duplicate, the full line amount).
     - Ceftriaxone: *Confirmed discrepancy*. "6 × ₹450 = ₹2,700; billed ₹4,500."
     - All other lines: *Verified legitimate*.
   - **Set B**
     - Every line: *Verified legitimate*. "Matches the discharge summary; arithmetic correct."
4. **Quality** tab: tick all 10 items → **Complete quality review**.
5. Status dropdown at the top of the workbench → **Report Pending Approval**.
6. **Report review** → check the preview → **Approve report for publication**. Status: *Report Ready*.

## 5. Patient: read the report and act

1. Patient → open the case → **View published report**.
   - Set A shows confirmed findings.
   - Set B shows every line verified.
2. Optional: on Set A, go to **Resolution**. Choose an action, edit and approve the letter, record that you sent it, then record the outcome.

The report shows a rupee amount for each line the reviewer confirmed as a discrepancy. In Set A that is the duplicate CT ₹8,500 (the amount the reviewer entered) plus the ceftriaxone ₹1,800 (calculated by the checks), so the confirmed amount at issue is **₹10,300**.
