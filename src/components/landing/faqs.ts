/** Questions shown on the landing page. The same text is published as structured data, so keep answers plain and self-contained. */
export const FAQS: { q: string; a: string }[] = [
  {
    q: "What is a medical bill audit?",
    a: "A medical bill audit is a line-by-line check of a hospital bill against the records behind it, such as the discharge summary, prescriptions, reports and pharmacy slips. It looks for arithmetic errors, wrong quantities, duplicate charges and items already covered by a package, and shows which charges are supported, which need clarification and which cannot yet be checked.",
  },
  {
    q: "How can I check whether my hospital bill is correct?",
    a: "Ask the hospital for the itemised bill, not just the summary. Check that the totals add up, look for the same test or item listed twice, compare medicine and consumable quantities with your records, and check whether anything billed separately is already part of an agreed package. Ask the billing desk in writing about anything you cannot match.",
  },
  {
    q: "What can I do if my health insurance claim was partly deducted?",
    a: "Ask your insurer or TPA for the deduction-wise reason and compare it with your policy wording. If you disagree, send a written grievance to the insurer's grievance redressal officer. If it is not resolved, you can register it on IRDAI's Bima Bharosa portal or, where the eligibility conditions are met, complain to the Insurance Ombudsman free of charge.",
  },
  {
    q: "What types of medical bills can I upload?",
    a: "Hospital bills from India: final and interim inpatient bills, outpatient and day-care bills, pharmacy invoices and diagnostic bills. Itemised bills give the most useful results. Upload clear PDF, JPG or PNG files.",
  },
  {
    q: "Does MedAudit guarantee that I will save money?",
    a: "No. Many bills turn out to be correct, and that is a useful answer too. When something does need clarification, the outcome depends on the hospital or insurer. MedAudit does not guarantee savings, refunds or any particular result.",
  },
  {
    q: "Does a flagged charge mean the hospital made a mistake?",
    a: "Not necessarily. A potential discrepancy is not a confirmed error. It means the documents do not fully line up yet, and there is often a reasonable explanation. MedAudit reports what the evidence shows and never accuses a hospital of wrongdoing.",
  },
  {
    q: "What documents should I provide?",
    a: "Start with the itemised hospital bill. Where you have them, add the discharge summary, prescriptions, investigation reports, pharmacy records, any signed package estimate, and your insurance policy and claim settlement letter. An invoice shows what was charged, not whether a service was ordered or given, so supporting records make the review much more useful.",
  },
  {
    q: "Is my medical information secure?",
    a: "Protecting your information is a core priority. Your cases are visible only to you and to authorised MedAudit staff, expert review is a separate consent you control, and nothing is shared externally without your approval. See the privacy section above for details.",
  },
  {
    q: "Can MedAudit help with insurance deductions?",
    a: "Yes. MedAudit helps you understand deductions and exclusions by comparing the claim decision with your policy documents, and helps you prepare clear questions for your insurer or TPA. A deduction is not assumed to be wrong; many follow policy terms.",
  },
  {
    q: "Does MedAudit automatically contact hospitals or insurers?",
    a: "No. MedAudit never contacts a hospital or insurer on its own and does not automatically submit disputes or grievances. It prepares draft letters and evidence summaries; you review them and decide whether and how to send them.",
  },
  {
    q: "How long does an audit take?",
    a: "It depends on the size of the bill, the number of documents and whether a finding needs expert review. Automated checks begin once your documents are processed; cases that need an analyst take longer. You can follow progress in your dashboard at every stage.",
  },
  {
    q: "What happens if supporting documents are missing?",
    a: "The affected items are marked as insufficient evidence, and MedAudit tells you which records would help. Missing evidence does not prove that a service was not provided. It only means the charge cannot be verified yet.",
  },
  {
    q: "Can I request a human review?",
    a: "Yes. Trained analysts review ambiguous or consequential findings, and you can ask for a human review of your case. A finding is only reported as a confirmed discrepancy after a reviewer has checked it.",
  },
];
