// Lists the admin can add to, edit, reorder and delete. `defaults` are created once, the first time a list is read.
import type { Content, Field, Permission } from "./schema.ts";

export type CollectionKey = "services" | "team" | "milestones" | "achievements" | "partners" | "testimonials" | "faqs" | "jobs";
export interface CollectionDef { key: CollectionKey; title: string; singular: string; permission: Permission; titleField: string; fields: Field[]; defaults?: Content[] }
export interface CmsItem { id: string; collection: CollectionKey; order: number; published: boolean; data: Content; updatedAt: string; updatedBy: string }

export const COLLECTIONS: CollectionDef[] = [
  {
    "key": "services",
    "title": "Services and pricing",
    "singular": "service",
    "permission": "content",
    "titleField": "title",
    "fields": [
      {
        "name": "title",
        "label": "Name",
        "type": "text",
        "required": true
      },
      {
        "name": "summary",
        "label": "Short summary",
        "type": "textarea",
        "required": true,
        "max": 400
      },
      {
        "name": "description",
        "label": "Details",
        "type": "textarea",
        "help": "Leave a blank line between paragraphs"
      },
      {
        "name": "features",
        "label": "What is included",
        "type": "lines",
        "help": "One per line"
      },
      {
        "name": "price",
        "label": "Price",
        "type": "text",
        "help": "For example: Free, or ₹499 per bill. Leave empty to show no price."
      },
      {
        "name": "priceNote",
        "label": "Price note",
        "type": "text"
      },
      {
        "name": "image",
        "label": "Picture",
        "type": "image"
      },
      {
        "name": "imageAlt",
        "label": "Picture description",
        "type": "text"
      }
    ],
    "defaults": [
      {
        "title": "Medical bill audit",
        "summary": "A line-by-line check of your hospital bill against the records behind it.",
        "description": "Every entry is checked for the issues that are easy to miss in a long bill. Price comparisons are made only when a reference genuinely applies to your hospital, treatment, location and date.",
        "features": [
          "Arithmetic and quantity checks",
          "Duplicate charge detection",
          "Package overlap checks",
          "A report with the evidence for each finding"
        ]
      },
      {
        "title": "Cross-document verification",
        "summary": "Billed services compared with prescriptions, reports and pharmacy records.",
        "description": "An invoice shows what was charged, not whether it was ordered or given. Supporting records are matched to bill lines, and source document and page references are kept.",
        "features": [
          "Prescriptions against pharmacy records",
          "Investigations against orders and reports",
          "Missing records named clearly"
        ]
      },
      {
        "title": "Insurance claim review",
        "summary": "Understand deductions and exclusions, and what to ask your insurer or TPA.",
        "description": "The claim decision is compared with your policy wording. A deduction is not assumed to be wrong; many follow policy terms.",
        "features": [
          "Deductions explained",
          "Policy clauses quoted with page references",
          "Draft grievance letter for you to review"
        ]
      },
      {
        "title": "Expert review",
        "summary": "Trained analysts check ambiguous or consequential findings.",
        "description": "A finding is only reported as a confirmed discrepancy after a reviewer has checked it. Expert review is a separate consent that you control.",
        "features": [
          "Reviewer assessment of the evidence",
          "Reviewer comments and recommendations"
        ]
      },
      {
        "title": "Guided next steps",
        "summary": "Clear questions, draft letters and escalation routes, ready for you to use.",
        "description": "Daavios prepares the material. You decide whether, when and how to send it.",
        "features": [
          "Clarification questions",
          "Draft letters and evidence pack",
          "Complaint routes and deadlines"
        ]
      }
    ]
  },
  {
    "key": "team",
    "title": "Team members",
    "singular": "team member",
    "permission": "content",
    "titleField": "name",
    "fields": [
      {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
      },
      {
        "name": "role",
        "label": "Role",
        "type": "text",
        "required": true
      },
      {
        "name": "bio",
        "label": "Short biography",
        "type": "textarea",
        "max": 1000
      },
      {
        "name": "photo",
        "label": "Photo",
        "type": "image"
      },
      {
        "name": "linkedin",
        "label": "LinkedIn",
        "type": "link"
      }
    ]
  },
  {
    "key": "milestones",
    "title": "Company journey",
    "singular": "milestone",
    "permission": "content",
    "titleField": "title",
    "fields": [
      {
        "name": "when",
        "label": "Year or date",
        "type": "text",
        "required": true,
        "max": 40
      },
      {
        "name": "title",
        "label": "What happened",
        "type": "text",
        "required": true
      },
      {
        "name": "description",
        "label": "Details",
        "type": "textarea",
        "max": 800
      }
    ]
  },
  {
    "key": "achievements",
    "title": "Achievements",
    "singular": "achievement",
    "permission": "content",
    "titleField": "title",
    "fields": [
      {
        "name": "title",
        "label": "Achievement",
        "type": "text",
        "required": true
      },
      {
        "name": "figure",
        "label": "Headline figure",
        "type": "text",
        "max": 30,
        "help": "Optional. Publish only figures you can back up."
      },
      {
        "name": "description",
        "label": "Details",
        "type": "textarea",
        "max": 800
      }
    ]
  },
  {
    "key": "partners",
    "title": "Clients and partners",
    "singular": "client or partner",
    "permission": "content",
    "titleField": "name",
    "fields": [
      {
        "name": "name",
        "label": "Name",
        "type": "text",
        "required": true
      },
      {
        "name": "kind",
        "label": "Type",
        "type": "select",
        "required": true,
        "options": [
          "Client",
          "Business partner",
          "Strategic alliance",
          "Collaboration"
        ]
      },
      {
        "name": "logo",
        "label": "Logo",
        "type": "image"
      },
      {
        "name": "website",
        "label": "Website",
        "type": "link"
      },
      {
        "name": "description",
        "label": "About the relationship",
        "type": "textarea",
        "max": 800
      }
    ]
  },
  {
    "key": "testimonials",
    "title": "Testimonials and stories",
    "singular": "testimonial",
    "permission": "content",
    "titleField": "name",
    "fields": [
      {
        "name": "name",
        "label": "Name as it should appear",
        "type": "text",
        "required": true
      },
      {
        "name": "context",
        "label": "Who they are",
        "type": "text",
        "help": "For example: Caregiver, Pune"
      },
      {
        "name": "kind",
        "label": "Type",
        "type": "select",
        "required": true,
        "options": [
          "Review",
          "Success story"
        ]
      },
      {
        "name": "rating",
        "label": "Rating out of 5",
        "type": "select",
        "options": [
          "5",
          "4",
          "3",
          "2",
          "1"
        ]
      },
      {
        "name": "quote",
        "label": "What they said",
        "type": "textarea",
        "required": true,
        "max": 800
      },
      {
        "name": "story",
        "label": "Longer story",
        "type": "textarea",
        "help": "For success stories"
      },
      {
        "name": "photo",
        "label": "Photo",
        "type": "image"
      },
      {
        "name": "consent",
        "label": "We have this person's permission to publish this",
        "type": "boolean",
        "required": true
      }
    ]
  },
  {
    "key": "faqs",
    "title": "FAQs",
    "singular": "question",
    "permission": "content",
    "titleField": "question",
    "fields": [
      {
        "name": "question",
        "label": "Question",
        "type": "text",
        "required": true,
        "max": 300
      },
      {
        "name": "answer",
        "label": "Answer",
        "type": "textarea",
        "required": true,
        "max": 3000
      },
      {
        "name": "category",
        "label": "Group heading",
        "type": "text",
        "max": 60
      },
      {
        "name": "showOnHome",
        "label": "Also show on the home page",
        "type": "boolean"
      }
    ],
    "defaults": [
      {
        "question": "What is a medical bill audit?",
        "answer": "A medical bill audit is a line-by-line check of a hospital bill against the records behind it, such as the discharge summary, prescriptions, reports and pharmacy slips. It looks for arithmetic errors, wrong quantities, duplicate charges and items already covered by a package, and shows which charges are supported, which need clarification and which cannot yet be checked.",
        "category": "Bills and findings",
        "showOnHome": true
      },
      {
        "question": "How can I check whether my hospital bill is correct?",
        "answer": "Ask the hospital for the itemised bill, not just the summary. Check that the totals add up, look for the same test or item listed twice, compare medicine and consumable quantities with your records, and check whether anything billed separately is already part of an agreed package. Ask the billing desk in writing about anything you cannot match.",
        "category": "Bills and findings",
        "showOnHome": true
      },
      {
        "question": "What can I do if my health insurance claim was partly deducted?",
        "answer": "Ask your insurer or TPA for the deduction-wise reason and compare it with your policy wording. If you disagree, send a written grievance to the insurer's grievance redressal officer. If it is not resolved, you can register it on IRDAI's Bima Bharosa portal or, where the eligibility conditions are met, complain to the Insurance Ombudsman free of charge.",
        "category": "Insurance",
        "showOnHome": true
      },
      {
        "question": "What types of medical bills can I upload?",
        "answer": "Hospital bills from India: final and interim inpatient bills, outpatient and day-care bills, pharmacy invoices and diagnostic bills. Itemised bills give the most useful results. Upload clear PDF, JPG or PNG files.",
        "category": "Using Daavios",
        "showOnHome": true
      },
      {
        "question": "Does Daavios guarantee that I will save money?",
        "answer": "No. Many bills turn out to be correct, and that is a useful answer too. When something does need clarification, the outcome depends on the hospital or insurer. Daavios does not guarantee savings, refunds or any particular result.",
        "category": "Bills and findings",
        "showOnHome": true
      },
      {
        "question": "Does a flagged charge mean the hospital made a mistake?",
        "answer": "Not necessarily. A potential discrepancy is not a confirmed error. It means the documents do not fully line up yet, and there is often a reasonable explanation. Daavios reports what the evidence shows and never accuses a hospital of wrongdoing.",
        "category": "Bills and findings",
        "showOnHome": true
      },
      {
        "question": "What documents should I provide?",
        "answer": "Start with the itemised hospital bill. Where you have them, add the discharge summary, prescriptions, investigation reports, pharmacy records, any signed package estimate, and your insurance policy and claim settlement letter. An invoice shows what was charged, not whether a service was ordered or given, so supporting records make the review much more useful.",
        "category": "Using Daavios",
        "showOnHome": true
      },
      {
        "question": "Is my medical information secure?",
        "answer": "Protecting your information is a core priority. Your cases are visible only to you and to authorised Daavios staff, expert review is a separate consent you control, and nothing is shared externally without your approval. Our Privacy Policy sets out the details.",
        "category": "Privacy and review",
        "showOnHome": true
      },
      {
        "question": "Can Daavios help with insurance deductions?",
        "answer": "Yes. Daavios helps you understand deductions and exclusions by comparing the claim decision with your policy documents, and helps you prepare clear questions for your insurer or TPA. A deduction is not assumed to be wrong; many follow policy terms.",
        "category": "Insurance",
        "showOnHome": true
      },
      {
        "question": "Does Daavios automatically contact hospitals or insurers?",
        "answer": "No. Daavios never contacts a hospital or insurer on its own and does not automatically submit disputes or grievances. It prepares draft letters and evidence summaries; you review them and decide whether and how to send them.",
        "category": "Insurance",
        "showOnHome": true
      },
      {
        "question": "How long does an audit take?",
        "answer": "It depends on the size of the bill, the number of documents and whether a finding needs expert review. Automated checks begin once your documents are processed; cases that need an analyst take longer. You can follow progress in your dashboard at every stage.",
        "category": "Using Daavios",
        "showOnHome": true
      },
      {
        "question": "What happens if supporting documents are missing?",
        "answer": "The affected items are marked as insufficient evidence, and Daavios tells you which records would help. Missing evidence does not prove that a service was not provided. It only means the charge cannot be verified yet.",
        "category": "Using Daavios",
        "showOnHome": true
      },
      {
        "question": "Can I request a human review?",
        "answer": "Yes. Trained analysts review ambiguous or consequential findings, and you can ask for a human review of your case. A finding is only reported as a confirmed discrepancy after a reviewer has checked it.",
        "category": "Privacy and review",
        "showOnHome": true
      }
    ]
  },
  {
    "key": "jobs",
    "title": "Job openings",
    "singular": "opening",
    "permission": "careers",
    "titleField": "title",
    "fields": [
      {
        "name": "title",
        "label": "Job title",
        "type": "text",
        "required": true
      },
      {
        "name": "kind",
        "label": "Type",
        "type": "select",
        "required": true,
        "options": [
          "Full-time",
          "Part-time",
          "Contract",
          "Internship"
        ]
      },
      {
        "name": "department",
        "label": "Department",
        "type": "text"
      },
      {
        "name": "location",
        "label": "Location",
        "type": "text",
        "required": true
      },
      {
        "name": "summary",
        "label": "Short summary",
        "type": "textarea",
        "required": true,
        "max": 400
      },
      {
        "name": "description",
        "label": "About the role",
        "type": "textarea",
        "help": "Leave a blank line between paragraphs"
      },
      {
        "name": "responsibilities",
        "label": "Responsibilities",
        "type": "lines",
        "help": "One per line"
      },
      {
        "name": "requirements",
        "label": "Requirements",
        "type": "lines",
        "help": "One per line"
      },
      {
        "name": "pay",
        "label": "Pay or stipend",
        "type": "text"
      },
      {
        "name": "closingDate",
        "label": "Applications close on",
        "type": "date",
        "help": "The opening is hidden after this day"
      }
    ]
  }
];

export const collectionDef = (key: string) => COLLECTIONS.find((collection) => collection.key === key);

// ── what visitors send us ──
export type SubmissionKind = "enquiry" | "application";
export const SUBMISSION_STATUSES: Record<SubmissionKind, string[]> = { enquiry: ["new", "in progress", "closed"], application: ["new", "shortlisted", "interviewing", "rejected", "hired"] };
export interface Submission { id: string; kind: SubmissionKind; createdAt: string; status: string; data: Content; note?: string; resume?: { fileId: string; name: string; sizeBytes: number }; updatedBy?: string; updatedAt?: string }
export const RESUME_MAX_BYTES = 3 * 1024 * 1024;
