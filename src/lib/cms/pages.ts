// The editable fields of every page, with the text shown until an admin changes it.
import { mergeContent, type Content, type Field } from "./schema.ts";

export interface PageDef { key: PageKey; title: string; path: string; fields: Field[] }
export type PageKey = "site" | "home" | "about" | "servicesPage" | "careersPage" | "contactPage" | "partnersPage" | "testimonialsPage" | "faqPage" | "privacy" | "terms";

export const PAGES: PageDef[] = [
  {
    "key": "site",
    "title": "Contact details, footer and announcements",
    "path": "/",
    "fields": [
      {
        "name": "announcementOn",
        "label": "Show the announcement bar",
        "type": "boolean",
        "default": false,
        "section": "Announcement bar (top of every page)"
      },
      {
        "name": "announcementText",
        "label": "Announcement",
        "type": "text",
        "default": ""
      },
      {
        "name": "announcementLink",
        "label": "Link for the announcement",
        "type": "link",
        "default": ""
      },
      {
        "name": "email",
        "label": "Contact email",
        "type": "email",
        "default": "",
        "section": "Contact details"
      },
      {
        "name": "supportEmail",
        "label": "Customer support email",
        "type": "email",
        "default": ""
      },
      {
        "name": "phone",
        "label": "Phone number",
        "type": "text",
        "default": ""
      },
      {
        "name": "address",
        "label": "Business address",
        "type": "textarea",
        "default": "",
        "max": 500
      },
      {
        "name": "hours",
        "label": "Support hours",
        "type": "text",
        "default": ""
      },
      {
        "name": "mapUrl",
        "label": "Map link",
        "type": "link",
        "default": ""
      },
      {
        "name": "linkedin",
        "label": "LinkedIn",
        "type": "link",
        "default": "",
        "section": "Social links"
      },
      {
        "name": "twitter",
        "label": "X (Twitter)",
        "type": "link",
        "default": ""
      },
      {
        "name": "instagram",
        "label": "Instagram",
        "type": "link",
        "default": ""
      },
      {
        "name": "facebook",
        "label": "Facebook",
        "type": "link",
        "default": ""
      },
      {
        "name": "youtube",
        "label": "YouTube",
        "type": "link",
        "default": ""
      },
      {
        "name": "footerAbout",
        "label": "Short description under the logo",
        "type": "textarea",
        "default": "Daavios helps patients and caregivers in India understand hospital bills, review insurance deductions and prepare evidence-backed questions for hospitals and insurers.",
        "section": "Footer",
        "max": 400
      },
      {
        "name": "disclaimer",
        "label": "Medical and financial disclaimer",
        "type": "textarea",
        "default": "Daavios provides bill review and decision support only. It is not medical, legal, insurance or financial advice, and it does not replace advice from your doctor, insurer or a qualified professional. Findings describe what the available documents show; a flagged item is not proof of an error or wrongdoing. Daavios does not guarantee savings, refunds or any outcome with a hospital or insurer, and it never contacts them on your behalf without your approval. Never delay emergency or necessary medical care to review a bill.",
        "max": 1500
      }
    ]
  },
  {
    "key": "home",
    "title": "Home page",
    "path": "/",
    "fields": [
      {
        "name": "heroBadge",
        "label": "Badge above the heading",
        "type": "text",
        "default": "Medical bill audit for patients in India",
        "section": "Top banner"
      },
      {
        "name": "heroTitle",
        "label": "Heading",
        "type": "text",
        "default": "Your medical bill deserves a"
      },
      {
        "name": "heroHighlight",
        "label": "Highlighted end of the heading",
        "type": "text",
        "default": "second look."
      },
      {
        "name": "heroIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Understand hospital charges, identify potential billing discrepancies, and get evidence-backed guidance on what to do next.",
        "max": 400
      },
      {
        "name": "heroPrimary",
        "label": "Main button",
        "type": "text",
        "default": "Review My Medical Bill"
      },
      {
        "name": "heroSecondary",
        "label": "Second button",
        "type": "text",
        "default": "See How It Works"
      },
      {
        "name": "heroPoints",
        "label": "Three short points",
        "type": "lines",
        "default": [
          "Every flag shows its evidence",
          "Human review for complex cases",
          "You decide what gets sent"
        ],
        "help": "One per line",
        "max": 3
      },
      {
        "name": "problemEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Why Daavios exists",
        "section": "The problem"
      },
      {
        "name": "problemTitle",
        "label": "Heading",
        "type": "text",
        "default": "Medical bills are hard to understand, even for careful readers."
      },
      {
        "name": "problemIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Most questions about a bill are reasonable ones, and most charges have an explanation. What is missing is an easy way to connect each charge to the records behind it.",
        "max": 600
      },
      {
        "name": "problems",
        "label": "Problem cards",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          }
        ],
        "default": [
          {
            "title": "Confusing hospital bills",
            "body": "Itemised bills can run to dozens of pages, with abbreviated descriptions, unit quantities and repeated entries that are hard to read without a billing background."
          },
          {
            "title": "Insurance deductions",
            "body": "Room-rent limits, exclusions, co-payments and other policy adjustments can reduce what your insurer pays, and the reasons are not always explained clearly."
          },
          {
            "title": "Charges that are hard to verify",
            "body": "Checking whether medicines, investigations, procedures and consumables match what was ordered and given usually means comparing several separate documents."
          },
          {
            "title": "No clear next step",
            "body": "Even when something looks unclear, it is hard to know what to ask the hospital or insurer, or which records would help answer the question."
          }
        ],
        "max": 6
      },
      {
        "name": "uspEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Why choose Daavios",
        "section": "Why choose Daavios (unique selling points)"
      },
      {
        "name": "uspTitle",
        "label": "Heading",
        "type": "text",
        "default": "Evidence first, and you stay in control."
      },
      {
        "name": "uspIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "",
        "max": 600
      },
      {
        "name": "usps",
        "label": "Selling points",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          }
        ],
        "default": [
          {
            "title": "Evidence before accusation",
            "body": "Every flag shows why it was raised and which record supports it."
          },
          {
            "title": "Prices only where they apply",
            "body": "A reference price is used only when it genuinely applies to your hospital, treatment, location and date."
          },
          {
            "title": "People check the findings",
            "body": "AI assists; fixed rules and trained human reviewers validate."
          },
          {
            "title": "You decide what is sent",
            "body": "Nothing goes to a hospital or insurer without your approval."
          }
        ],
        "max": 8
      },
      {
        "name": "aboutEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Who we are",
        "section": "Our vision (links to About us)"
      },
      {
        "name": "aboutTitle",
        "label": "Heading",
        "type": "text",
        "default": "A clearer bill for every patient."
      },
      {
        "name": "aboutIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Daavios is an India-focused medical bill audit service that helps patients and caregivers understand what they are being asked to pay, and why.",
        "max": 600
      },
      {
        "name": "aboutLink",
        "label": "Link text",
        "type": "text",
        "default": "Read about us"
      },
      {
        "name": "howEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "How Daavios works",
        "section": "How it works"
      },
      {
        "name": "howTitle",
        "label": "Heading",
        "type": "text",
        "default": "From a stack of documents to a clear, evidence-backed answer."
      },
      {
        "name": "howIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Four steps, with you in control at each one. Nothing is shared with a hospital or insurer unless you choose to share it.",
        "max": 600
      },
      {
        "name": "steps",
        "label": "Steps",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          },
          {
            "name": "points",
            "label": "Points",
            "type": "lines",
            "default": [],
            "help": "One per line"
          }
        ],
        "default": [
          {
            "title": "Upload your documents",
            "body": "Add your bill and whatever supporting records you have. More context means fewer open questions.",
            "points": [
              "Hospital bills",
              "Prescriptions",
              "Discharge summaries",
              "Investigation reports",
              "Pharmacy records",
              "Insurance policy & claim documents"
            ]
          },
          {
            "title": "We review the charges",
            "body": "Each bill entry is read and checked: arithmetic, quantities, duplicates and package terms, then cross-checked against your supporting records and any pricing rules that genuinely apply to your hospital, treatment, location and date.",
            "points": []
          },
          {
            "title": "Review the findings",
            "body": "Every line receives one of four audit outcomes, with the reasoning and sources behind it.",
            "points": []
          },
          {
            "title": "Get your next steps",
            "body": "You receive:",
            "points": [
              "An audit report",
              "Evidence references",
              "Items requiring clarification",
              "Suggested questions",
              "Draft clarification or dispute letters, where appropriate"
            ]
          }
        ],
        "max": 4
      },
      {
        "name": "videoEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Watch how it works",
        "section": "Video"
      },
      {
        "name": "videoTitle",
        "label": "Heading",
        "type": "text",
        "default": "Follow one hospital bill from upload to answers."
      },
      {
        "name": "videoIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "A short walkthrough with an illustrative patient. All names, bills and amounts shown are fictional.",
        "max": 600
      },
      {
        "name": "videoUrl",
        "label": "Video address",
        "type": "video",
        "default": "",
        "help": "An https MP4, YouTube or Vimeo address. Leave empty to show the built-in walkthrough."
      },
      {
        "name": "videoPoster",
        "label": "Picture shown before the video plays",
        "type": "image",
        "default": ""
      },
      {
        "name": "featuresEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Features and capabilities",
        "section": "Features"
      },
      {
        "name": "featuresTitle",
        "label": "Heading",
        "type": "text",
        "default": "A careful review of every charge, and the evidence behind it."
      },
      {
        "name": "featuresIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Daavios combines rule-based checks, cross-document verification and human expertise, so every finding can be traced back to a source.",
        "max": 600
      },
      {
        "name": "featureCards",
        "label": "Feature cards (the six panels, in order)",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          },
          {
            "name": "points",
            "label": "Points",
            "type": "lines",
            "default": [],
            "help": "One per line"
          }
        ],
        "default": [
          {
            "title": "Medical bill analysis",
            "body": "Every line item is checked for the mechanical issues that are easy to miss in a long bill. Price comparisons are made only when a reference genuinely applies to your hospital, treatment, location and date.",
            "points": [
              "Arithmetic checks",
              "Quantity checks",
              "Duplicate charge detection",
              "Package overlap checks",
              "Potential unbundling or inappropriate billing indicators",
              "Pricing checks where applicable reference data exists"
            ]
          },
          {
            "title": "Expert review",
            "body": "Trained analysts review ambiguous or consequential findings before they are reported as confirmed. AI assists; it does not make the final call.",
            "points": [
              "Expert assessment of evidence and outcomes",
              "Reviewer comments and recommendations",
              "Material findings approved before publication"
            ]
          },
          {
            "title": "Cross-document verification",
            "body": "",
            "points": [
              "Compare billed services with supporting records.",
              "Match prescriptions with pharmacy records and administration evidence.",
              "Compare investigations with orders and reports.",
              "Preserve source document and page references."
            ]
          },
          {
            "title": "Insurance claim review",
            "body": "Understand deductions and exclusions, compare the claim with your policy wording, and see which adjustments need clarification. A deduction is not assumed to be wrong.",
            "points": []
          },
          {
            "title": "Evidence-backed reports",
            "body": "A clear report you can read, keep and share, with an explanation for every flagged item.",
            "points": [
              "Original billed amount",
              "Amount reviewed",
              "Verified legitimate items",
              "Confirmed discrepancies",
              "Potential discrepancies",
              "Items requiring additional evidence",
              "Supporting document references",
              "Explanations for flagged items"
            ]
          },
          {
            "title": "Guided next steps",
            "body": "Know exactly what to ask and what to attach. Daavios prepares the material; you review it and decide whether, when and how to send it.",
            "points": [
              "Clarification questions",
              "Draft letters",
              "Evidence summaries",
              "Escalation guidance",
              "Hospital & insurer communications"
            ]
          }
        ],
        "max": 6
      },
      {
        "name": "servicesLink",
        "label": "Link to the services page",
        "type": "text",
        "default": "See all services and pricing"
      },
      {
        "name": "sampleEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Sample audit report",
        "section": "Sample report"
      },
      {
        "name": "sampleTitle",
        "label": "Heading",
        "type": "text",
        "default": "See what a Daavios report looks like."
      },
      {
        "name": "sampleIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Select a finding to see the bill line, the records it was checked against and the suggested next step.",
        "max": 600
      },
      {
        "name": "privacyEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Privacy, security and data protection",
        "section": "Privacy section"
      },
      {
        "name": "privacyTitle",
        "label": "Heading",
        "type": "text",
        "default": "Your medical records are sensitive. We treat them that way."
      },
      {
        "name": "privacyIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Privacy is a core part of how Daavios is built, not an afterthought. Here is plainly how your documents are handled.",
        "max": 600
      },
      {
        "name": "privacyItems",
        "label": "Privacy points",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          }
        ],
        "default": [
          {
            "title": "How uploads are handled",
            "body": "Documents are attached to your case and used to prepare your audit. Only PDF, JPG and PNG files are accepted, and files that are unsupported or too large are rejected before processing."
          },
          {
            "title": "How access is controlled",
            "body": "You sign in to see your cases. Patient accounts can see only their own cases and documents. Internal records, such as reviewer notes and reference data, are not shown to patient accounts. Internal access is limited to authorised Daavios staff."
          },
          {
            "title": "When analysts see your documents",
            "body": "Trained Daavios analysts may view your documents to review findings. Expert review is a separate consent that you can give or withdraw, and reviewer actions are recorded in an audit trail."
          },
          {
            "title": "How documents are stored",
            "body": "Your documents and case records are stored in Daavios' managed cloud database, accessed only through the Daavios service. They are not made public."
          },
          {
            "title": "Retention and deletion",
            "body": "You can ask us to delete your account, cases and documents at any time. The Privacy Policy sets out what we keep and why."
          },
          {
            "title": "How AI is used",
            "body": "AI helps read documents and suggest findings. Arithmetic and applicable price rules are checked by fixed logic, and ambiguous or high-impact findings go to a human reviewer. AI output is never treated as a final decision."
          }
        ],
        "max": 9
      },
      {
        "name": "privacyNote",
        "label": "Closing line",
        "type": "textarea",
        "default": "You stay in control: you choose what to upload, which consents to give, and whether anything is shared with a hospital or insurer.",
        "max": 400
      },
      {
        "name": "audienceEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Who Daavios is for",
        "section": "Who it is for"
      },
      {
        "name": "audienceTitle",
        "label": "Heading",
        "type": "text",
        "default": "Built for the people who actually receive the bill."
      },
      {
        "name": "audiences",
        "label": "Audience cards",
        "type": "group",
        "fields": [
          {
            "name": "title",
            "label": "Title",
            "type": "text",
            "default": ""
          },
          {
            "name": "body",
            "label": "Text",
            "type": "textarea",
            "default": "",
            "max": 800
          },
          {
            "name": "points",
            "label": "Points",
            "type": "lines",
            "default": [],
            "help": "One per line"
          }
        ],
        "default": [
          {
            "title": "Patients",
            "body": "Understand your hospital bill line by line and see which items, if any, need clarification before you pay or settle.",
            "points": [
              "Plain-language explanations",
              "Items to ask about",
              "Your own case dashboard"
            ]
          },
          {
            "title": "Caregivers",
            "body": "Help a parent, partner or relative review medical expenses and keep their supporting documents organised in one place.",
            "points": [
              "Review on a family member's behalf",
              "All documents in one case",
              "Clear progress at every step"
            ]
          },
          {
            "title": "Insurance users",
            "body": "Understand why parts of a claim were deducted and prepare evidence-backed questions for your insurer or TPA.",
            "points": [
              "Deductions explained",
              "Policy wording compared",
              "Questions ready to send"
            ]
          }
        ],
        "max": 3
      },
      {
        "name": "testimonialsTitle",
        "label": "Testimonials heading (shown once testimonials are published)",
        "type": "text",
        "default": "What people say",
        "section": "Testimonials and clients"
      },
      {
        "name": "partnersTitle",
        "label": "Clients and partners heading (shown once any are published)",
        "type": "text",
        "default": "Who we work with"
      },
      {
        "name": "faqEyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Frequently asked questions",
        "section": "Frequently asked questions"
      },
      {
        "name": "faqTitle",
        "label": "Heading",
        "type": "text",
        "default": "Honest answers, before you upload anything."
      },
      {
        "name": "faqIntro",
        "label": "Introduction",
        "type": "textarea",
        "default": "If your question is not answered here, contact us or ask from your case. We would rather explain than overpromise.",
        "max": 600
      },
      {
        "name": "ctaTitle",
        "label": "Heading",
        "type": "text",
        "default": "Don't let confusing medical bills leave you guessing.",
        "section": "Closing banner"
      },
      {
        "name": "ctaBody",
        "label": "Text",
        "type": "textarea",
        "default": "Get a clearer understanding of your hospital charges with evidence-backed medical bill reviews.",
        "max": 400
      },
      {
        "name": "ctaPrimary",
        "label": "Main button",
        "type": "text",
        "default": "Start Your Bill Review"
      },
      {
        "name": "ctaSecondary",
        "label": "Second button",
        "type": "text",
        "default": "Learn How It Works"
      }
    ]
  },
  {
    "key": "about",
    "title": "About us",
    "path": "/about",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "About"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "About Daavios"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Daavios is an India-focused medical bill audit service. It helps patients and caregivers understand hospital bills, check charges against supporting records, make sense of insurance deductions and prepare clear, evidence-backed questions for hospitals and insurers.",
        "max": 800
      },
      {
        "name": "image",
        "label": "Banner picture",
        "type": "image",
        "default": ""
      },
      {
        "name": "imageAlt",
        "label": "Picture description",
        "type": "text",
        "default": ""
      },
      {
        "name": "backgroundTitle",
        "label": "Heading",
        "type": "text",
        "default": "Our background",
        "section": "Background"
      },
      {
        "name": "background",
        "label": "Text",
        "type": "textarea",
        "default": "A medical bill audit is a line-by-line check of a hospital bill against the records behind it. It looks for arithmetic errors, wrong quantities, duplicate charges and package overlaps, and separates charges that are supported from those that need clarification or more evidence.\n\nDaavios exists because most people receive that bill with no easy way to connect each charge to the records behind it.",
        "help": "Leave a blank line between paragraphs"
      },
      {
        "name": "missionTitle",
        "label": "Heading",
        "type": "text",
        "default": "Our mission",
        "section": "Mission and vision"
      },
      {
        "name": "mission",
        "label": "Mission",
        "type": "textarea",
        "default": "To help every patient and caregiver understand a hospital bill, and ask fair, evidence-backed questions about it.",
        "max": 800
      },
      {
        "name": "visionTitle",
        "label": "Heading",
        "type": "text",
        "default": "Our vision"
      },
      {
        "name": "vision",
        "label": "Vision",
        "type": "textarea",
        "default": "Medical billing that patients in India can read, check and trust.",
        "max": 800
      },
      {
        "name": "principlesTitle",
        "label": "Heading",
        "type": "text",
        "default": "Our principles",
        "section": "Principles"
      },
      {
        "name": "principles",
        "label": "Principles",
        "type": "lines",
        "default": [
          "Evidence before accusation: every flag shows why it was raised and which record supports it.",
          "A reference price is used only when it genuinely applies to the hospital, treatment, location and date.",
          "AI assists; deterministic rules and trained human reviewers validate.",
          "You stay in control of every communication with a hospital or insurer.",
          "No guaranteed savings, and never a reason to delay necessary medical care."
        ],
        "help": "One per line"
      },
      {
        "name": "teamTitle",
        "label": "Team heading",
        "type": "text",
        "default": "Our team",
        "section": "Team, journey and achievements (add entries in their own sections of the admin panel)"
      },
      {
        "name": "teamIntro",
        "label": "Team introduction",
        "type": "textarea",
        "default": "",
        "max": 600
      },
      {
        "name": "journeyTitle",
        "label": "Journey heading",
        "type": "text",
        "default": "Our journey"
      },
      {
        "name": "achievementsTitle",
        "label": "Achievements heading",
        "type": "text",
        "default": "Achievements"
      }
    ]
  },
  {
    "key": "servicesPage",
    "title": "Services page",
    "path": "/services",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Services"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "What we do"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Ways Daavios helps you understand a hospital bill and respond to it, with what each one includes.",
        "max": 800
      },
      {
        "name": "pricingTitle",
        "label": "Heading",
        "type": "text",
        "default": "Pricing",
        "section": "Pricing (set each price on the service itself)"
      },
      {
        "name": "pricingNote",
        "label": "Note about pricing",
        "type": "textarea",
        "default": "Where a fee applies, it is shown to you before you pay.",
        "max": 800
      }
    ]
  },
  {
    "key": "careersPage",
    "title": "Careers page",
    "path": "/careers",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Careers"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "Work with us"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Help patients make sense of their medical bills.",
        "max": 800
      },
      {
        "name": "whyTitle",
        "label": "Heading",
        "type": "text",
        "default": "Why join us",
        "section": "Why join"
      },
      {
        "name": "why",
        "label": "Text",
        "type": "textarea",
        "default": "Our work sits between healthcare, insurance and technology, and it has to be careful: people rely on it to decide what to ask and what to pay.",
        "help": "Leave a blank line between paragraphs"
      },
      {
        "name": "jobsTitle",
        "label": "Openings heading",
        "type": "text",
        "default": "Jobs",
        "section": "Openings (add them under Job openings)"
      },
      {
        "name": "internshipsTitle",
        "label": "Internships heading",
        "type": "text",
        "default": "Internships"
      },
      {
        "name": "emptyText",
        "label": "Shown when nothing is open",
        "type": "textarea",
        "default": "There are no openings right now. Please check back later.",
        "max": 400
      },
      {
        "name": "consent",
        "label": "Consent wording on the application form",
        "type": "textarea",
        "default": "I agree that Daavios may keep my details and CV to assess this application.",
        "max": 400,
        "section": "Application form"
      },
      {
        "name": "success",
        "label": "Message after applying",
        "type": "textarea",
        "default": "Thank you. We have received your application.",
        "max": 400
      }
    ]
  },
  {
    "key": "contactPage",
    "title": "Contact page",
    "path": "/contact",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Contact"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "Contact us"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Questions about Daavios, partnerships or your account: send us a message.",
        "max": 800
      },
      {
        "name": "detailsTitle",
        "label": "Heading",
        "type": "text",
        "default": "Contact details",
        "section": "Details (the addresses and numbers are under Contact details, footer and announcements)"
      },
      {
        "name": "supportInfo",
        "label": "Customer support information",
        "type": "textarea",
        "default": "If you already have an account, the quickest way to reach us about a review is from your case. Please do not send medical documents by any other channel; upload them to your case, where access is controlled.",
        "max": 1500,
        "help": "Leave a blank line between paragraphs"
      },
      {
        "name": "formTitle",
        "label": "Heading",
        "type": "text",
        "default": "Send us a message",
        "section": "Enquiry form"
      },
      {
        "name": "topics",
        "label": "Topics people can choose",
        "type": "lines",
        "default": [
          "General question",
          "Help with my account or case",
          "Partnership",
          "Press",
          "Privacy request"
        ],
        "help": "One per line",
        "max": 12
      },
      {
        "name": "consent",
        "label": "Consent wording",
        "type": "textarea",
        "default": "I agree that Daavios may use these details to reply to me.",
        "max": 400
      },
      {
        "name": "success",
        "label": "Message after sending",
        "type": "textarea",
        "default": "Thank you. We have received your message and will reply by email.",
        "max": 400
      }
    ]
  },
  {
    "key": "partnersPage",
    "title": "Clients and partners page",
    "path": "/partners",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Clients and partners"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "Who we work with"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Organisations we serve and collaborate with.",
        "max": 800
      },
      {
        "name": "emptyText",
        "label": "Shown while none are published",
        "type": "textarea",
        "default": "We will introduce our clients and partners here.",
        "max": 400
      },
      {
        "name": "ctaText",
        "label": "Invitation to partner",
        "type": "textarea",
        "default": "Interested in working with us?",
        "max": 400
      }
    ]
  },
  {
    "key": "testimonialsPage",
    "title": "Testimonials page",
    "path": "/testimonials",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Testimonials"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "Experiences with Daavios"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Feedback and success stories, published with permission.",
        "max": 800
      },
      {
        "name": "emptyText",
        "label": "Shown while none are published",
        "type": "textarea",
        "default": "We have not published any testimonials yet.",
        "max": 400
      },
      {
        "name": "disclaimer",
        "label": "Note under the testimonials",
        "type": "textarea",
        "default": "Each experience is individual. Daavios does not guarantee savings, refunds or any outcome.",
        "max": 500
      }
    ]
  },
  {
    "key": "faqPage",
    "title": "FAQs page",
    "path": "/faqs",
    "fields": [
      {
        "name": "eyebrow",
        "label": "Small heading",
        "type": "text",
        "default": "Help"
      },
      {
        "name": "title",
        "label": "Page heading",
        "type": "text",
        "default": "Frequently asked questions"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Answers about what Daavios does and does not do.",
        "max": 800
      },
      {
        "name": "more",
        "label": "Line under the questions",
        "type": "textarea",
        "default": "Still have a question?",
        "max": 300
      }
    ]
  },
  {
    "key": "privacy",
    "title": "Privacy Policy",
    "path": "/privacy",
    "fields": [
      {
        "name": "title",
        "label": "Heading",
        "type": "text",
        "default": "Privacy Policy",
        "section": "English"
      },
      {
        "name": "updated",
        "label": "Version and date line",
        "type": "text",
        "default": "Version 1.0 · last updated 9 December 2026"
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "Daavios helps you understand a hospital bill. To do that we handle personal and health information, so this page explains in plain words what we collect, why, who can see it, and what you can do about it. It describes how the service works today."
      },
      {
        "name": "sections",
        "label": "Sections",
        "type": "group",
        "fields": [
          {
            "name": "heading",
            "label": "Heading",
            "type": "text",
            "default": ""
          },
          {
            "name": "text",
            "label": "Paragraphs",
            "type": "textarea",
            "default": "",
            "help": "Leave a blank line between paragraphs"
          },
          {
            "name": "bullets",
            "label": "Bullet points",
            "type": "lines",
            "default": [],
            "help": "One per line",
            "max": 60
          }
        ],
        "default": [
          {
            "heading": "What we collect",
            "text": "",
            "bullets": [
              "Account details: your name and email address, and a password (stored only as a one-way hash, never in readable form). If you sign in with Google, we receive your name, your email address and a Google account identifier. We do not receive your Google password.",
              "Your language choice and notification preference.",
              "Case details you enter: patient name, hospital, city and state, admission and discharge dates, treatment, bill amount, payment status, and insurance details such as the insurer and policy number.",
              "Documents you upload: itemized bills, discharge summaries, lab or radiology reports, prescriptions, insurer letters and similar records, in PDF, JPG or PNG form. These can contain health information.",
              "What the service produces: bill lines read from your documents, audit checks, reviewer decisions, reports, draft letters, notifications, and the consent choices you make.",
              "Activity records: when documents are opened or downloaded and when staff act on a case, kept in an audit log."
            ]
          },
          {
            "heading": "If you write to us or apply for a job",
            "text": "You can use our website without an account to send an enquiry or apply for an opening. We keep what you type (your name, email address, phone number if you give one, and your message or cover note) and, for job applications, your CV. Only the staff who handle enquiries or hiring can see them. We use them to reply to you or assess your application, and delete them on request. Please do not put medical information in these forms.",
            "bullets": []
          },
          {
            "heading": "Why we use it",
            "text": "We do not sell your information, and we do not use it for advertising.",
            "bullets": [
              "To create and secure your account and let you sign in.",
              "To read your bill and records, run checks on the charges, let a trained analyst review the findings and prepare your report.",
              "To email you account messages: a link to confirm your email address and a link to reset your password.",
              "To keep the service safe and to be able to show who accessed what."
            ]
          },
          {
            "heading": "Who can see your information",
            "text": "Other patients cannot see your cases or documents.",
            "bullets": [
              "You.",
              "People you choose: if you share a case with someone, they can see that case until the access expires or you remove it.",
              "Daavios analysts and staff, to review your case. Expert review by an analyst is a separate consent that you can give or withdraw for each case; without it, no human-reviewed report can be published."
            ]
          },
          {
            "heading": "Services that help us run Daavios",
            "text": "We use outside providers for specific jobs. Each receives only what that job needs.",
            "bullets": [
              "Google Gemini (Google): when a case is accepted, the itemized bill you uploaded is sent to Google's Gemini service so the bill lines can be read automatically. The reading is only a proposal: you confirm it, and the checks and decisions are made by fixed rules and human reviewers.",
              "Google sign-in: if you choose “Continue with Google”.",
              "Resend: delivers our account emails (confirmation and password reset). It receives your email address and your first name.",
              "Cloud hosting and database providers: store the service, your records and your uploaded files."
            ]
          },
          {
            "heading": "How we protect it",
            "text": "No system is perfectly secure. If we learn of a breach that affects you, we will tell you as the law requires.",
            "bullets": [
              "Uploaded files are encrypted before they are stored.",
              "You must sign in to see anything. Patient accounts can open only their own cases and cases shared with them.",
              "Connections to the service use HTTPS, and the sign-in cookie cannot be read by page scripts.",
              "Access to documents and key actions is recorded in an audit log that is built so changes to it can be detected."
            ]
          },
          {
            "heading": "Cookies and similar storage",
            "text": "",
            "bullets": [
              "One sign-in cookie that keeps you signed in. A short-lived cookie is used only while you sign in with Google.",
              "Your browser remembers your language choice.",
              "We do not use advertising or tracking cookies."
            ]
          },
          {
            "heading": "How long we keep it",
            "text": "We keep your account and cases until you ask us to delete them. You can ask at any time (see “Your choices” below). We may have to keep a limited record where the law requires it, for example proof of consent.",
            "bullets": []
          },
          {
            "heading": "Your choices",
            "text": "",
            "bullets": [
              "See and download your information: use “Download my data” in Settings.",
              "Withdraw optional consents for a case: Settings → Privacy and consent.",
              "Change your language: Profile & settings, at any time.",
              "Ask us to correct or delete your information, or to close your account: contact us using the details below.",
              "Complain: contact us first. You may also approach the Data Protection Board of India once it is operating."
            ]
          },
          {
            "heading": "Children",
            "text": "Daavios is for adults. If you upload a bill or records for a child, you must be that child's parent or legal guardian.",
            "bullets": []
          },
          {
            "heading": "Not medical or legal advice",
            "text": "Daavios supports your decisions about a bill. It does not give medical, legal or insurance advice, and it does not guarantee any result with a hospital or insurer.",
            "bullets": []
          },
          {
            "heading": "Changes to this policy",
            "text": "If we change this policy in a way that matters to you, we will update the version and date at the top and tell you in the app.",
            "bullets": []
          }
        ]
      },
      {
        "name": "titleHi",
        "label": "Heading",
        "type": "text",
        "default": "गोपनीयता नीति",
        "section": "Hindi"
      },
      {
        "name": "updatedHi",
        "label": "Version and date line",
        "type": "text",
        "default": "संस्करण 1.0 · अंतिम अपडेट 9 December 2026"
      },
      {
        "name": "introHi",
        "label": "Introduction",
        "type": "textarea",
        "default": "Daavios आपको अस्पताल का बिल समझने में मदद करता है। इसके लिए हम आपकी व्यक्तिगत और स्वास्थ्य संबंधी जानकारी संभालते हैं। इस पृष्ठ पर सरल शब्दों में बताया गया है कि हम क्या इकट्ठा करते हैं, क्यों, उसे कौन देख सकता है और आपके पास क्या विकल्प हैं। यह बताता है कि सेवा आज कैसे काम करती है।"
      },
      {
        "name": "sectionsHi",
        "label": "Sections",
        "type": "group",
        "fields": [
          {
            "name": "heading",
            "label": "Heading",
            "type": "text",
            "default": ""
          },
          {
            "name": "text",
            "label": "Paragraphs",
            "type": "textarea",
            "default": "",
            "help": "Leave a blank line between paragraphs"
          },
          {
            "name": "bullets",
            "label": "Bullet points",
            "type": "lines",
            "default": [],
            "help": "One per line",
            "max": 60
          }
        ],
        "default": [
          {
            "heading": "हम क्या जानकारी इकट्ठा करते हैं",
            "text": "",
            "bullets": [
              "खाते की जानकारी: आपका नाम, ईमेल पता और पासवर्ड (पासवर्ड केवल एकतरफ़ा हैश के रूप में रखा जाता है, पढ़ने योग्य रूप में कभी नहीं)। यदि आप Google से साइन इन करते हैं, तो हमें आपका नाम, ईमेल पता और Google खाते की पहचान मिलती है। हमें आपका Google पासवर्ड नहीं मिलता।",
              "आपकी भाषा की पसंद और सूचना की पसंद।",
              "केस की जो जानकारी आप भरते हैं: मरीज़ का नाम, अस्पताल, शहर और राज्य, भर्ती और छुट्टी की तारीख़ें, इलाज, बिल की राशि, भुगतान की स्थिति, और बीमा की जानकारी जैसे बीमा कंपनी और पॉलिसी नंबर।",
              "आपके अपलोड किए दस्तावेज़: विस्तृत (आइटमवार) बिल, डिस्चार्ज सारांश, लैब या रेडियोलॉजी रिपोर्ट, पर्चे, बीमा कंपनी के पत्र और ऐसे ही अन्य कागज़ात, PDF, JPG या PNG रूप में। इनमें स्वास्थ्य संबंधी जानकारी हो सकती है।",
              "सेवा जो तैयार करती है: आपके दस्तावेज़ों से पढ़ी गई बिल की पंक्तियाँ, जाँच के नतीजे, समीक्षक के निर्णय, रिपोर्ट, मसौदा पत्र, सूचनाएँ और आपकी सहमति के विकल्प।",
              "गतिविधि का रिकॉर्ड: दस्तावेज़ कब खोले या डाउनलोड किए गए और स्टाफ ने केस पर कब क्या किया, यह ऑडिट लॉग में रखा जाता है।"
            ]
          },
          {
            "heading": "यदि आप हमें लिखते हैं या नौकरी के लिए आवेदन करते हैं",
            "text": "आप बिना खाता बनाए हमारी वेबसाइट से पूछताछ भेज सकते हैं या किसी पद के लिए आवेदन कर सकते हैं। आप जो लिखते हैं (आपका नाम, ईमेल पता, फ़ोन नंबर यदि आप देते हैं, और आपका संदेश या आवेदन पत्र) हम रखते हैं, और नौकरी के आवेदन में आपका बायोडाटा भी। इन्हें केवल पूछताछ या भर्ती देखने वाला स्टाफ देख सकता है। हम इनका उपयोग आपको उत्तर देने या आपके आवेदन पर विचार करने के लिए करते हैं, और अनुरोध पर इन्हें हटा देते हैं। कृपया इन फ़ॉर्म में चिकित्सा संबंधी जानकारी न लिखें।",
            "bullets": []
          },
          {
            "heading": "हम इसका उपयोग क्यों करते हैं",
            "text": "हम आपकी जानकारी बेचते नहीं हैं और विज्ञापन के लिए उसका उपयोग नहीं करते।",
            "bullets": [
              "आपका खाता बनाने, उसे सुरक्षित रखने और आपको साइन इन करने देने के लिए।",
              "आपका बिल और रिकॉर्ड पढ़ने, शुल्कों की जाँच चलाने, प्रशिक्षित विश्लेषक से निष्कर्षों की समीक्षा कराने और आपकी रिपोर्ट तैयार करने के लिए।",
              "आपको खाते से जुड़े ईमेल भेजने के लिए: ईमेल की पुष्टि का लिंक और पासवर्ड रीसेट का लिंक।",
              "सेवा को सुरक्षित रखने और यह दिखा पाने के लिए कि किसने क्या देखा।"
            ]
          },
          {
            "heading": "आपकी जानकारी कौन देख सकता है",
            "text": "दूसरे मरीज़ आपके केस या दस्तावेज़ नहीं देख सकते।",
            "bullets": [
              "आप।",
              "वे लोग जिन्हें आप चुनते हैं: यदि आप कोई केस किसी के साथ साझा करते हैं, तो वह व्यक्ति उस केस को तब तक देख सकता है जब तक पहुँच की अवधि समाप्त न हो या आप उसे हटा न दें।",
              "Daavios के विश्लेषक और स्टाफ, आपके केस की समीक्षा के लिए। विश्लेषक द्वारा समीक्षा हर केस के लिए एक अलग सहमति है जिसे आप दे या वापस ले सकते हैं; इसके बिना मानव-समीक्षित रिपोर्ट प्रकाशित नहीं की जा सकती।"
            ]
          },
          {
            "heading": "वे सेवाएँ जो Daavios चलाने में मदद करती हैं",
            "text": "हम कुछ खास कामों के लिए बाहरी सेवा प्रदाताओं का उपयोग करते हैं। हर एक को केवल उतनी ही जानकारी मिलती है जितनी उस काम के लिए ज़रूरी है।",
            "bullets": [
              "Google Gemini (Google): जब कोई केस स्वीकार किया जाता है, तो आपका अपलोड किया विस्तृत बिल Google की Gemini सेवा को भेजा जाता है ताकि बिल की पंक्तियाँ अपने-आप पढ़ी जा सकें। यह पढ़ना केवल एक सुझाव है: आप उसकी पुष्टि करते हैं, और जाँच व निर्णय तय नियमों और मानव समीक्षकों द्वारा किए जाते हैं।",
              "Google साइन-इन: यदि आप “Google से जारी रखें” चुनते हैं।",
              "Resend: हमारे खाते के ईमेल (पुष्टि और पासवर्ड रीसेट) पहुँचाता है। उसे आपका ईमेल पता और आपका पहला नाम मिलता है।",
              "क्लाउड होस्टिंग और डेटाबेस प्रदाता: सेवा, आपके रिकॉर्ड और अपलोड की गई फ़ाइलों को संग्रहीत करते हैं।"
            ]
          },
          {
            "heading": "हम इसे कैसे सुरक्षित रखते हैं",
            "text": "कोई भी प्रणाली पूरी तरह सुरक्षित नहीं होती। यदि हमें किसी ऐसे उल्लंघन का पता चलता है जो आपको प्रभावित करता है, तो हम कानून के अनुसार आपको बताएँगे।",
            "bullets": [
              "अपलोड की गई फ़ाइलें संग्रहीत करने से पहले एन्क्रिप्ट की जाती हैं।",
              "कुछ भी देखने के लिए साइन इन करना ज़रूरी है। मरीज़ के खाते केवल अपने केस और अपने साथ साझा किए गए केस खोल सकते हैं।",
              "सेवा से कनेक्शन HTTPS पर होते हैं, और साइन-इन कुकी को पृष्ठ की स्क्रिप्ट नहीं पढ़ सकतीं।",
              "दस्तावेज़ों तक पहुँच और मुख्य कार्यों का रिकॉर्ड एक ऑडिट लॉग में रखा जाता है, जिसे इस तरह बनाया गया है कि उसमें बदलाव पकड़े जा सकें।"
            ]
          },
          {
            "heading": "कुकी और इसी तरह का भंडारण",
            "text": "",
            "bullets": [
              "एक साइन-इन कुकी, जो आपको साइन इन रखती है। Google से साइन इन करते समय ही एक अल्पकालिक कुकी का उपयोग होता है।",
              "आपका ब्राउज़र आपकी भाषा की पसंद याद रखता है।",
              "हम विज्ञापन या ट्रैकिंग कुकी का उपयोग नहीं करते।"
            ]
          },
          {
            "heading": "हम इसे कितने समय तक रखते हैं",
            "text": "आपका खाता और केस तब तक रखे जाते हैं जब तक आप उन्हें हटाने के लिए नहीं कहते। आप कभी भी कह सकते हैं (नीचे “आपके विकल्प” देखें)। जहाँ कानून माँगे, वहाँ हमें सीमित रिकॉर्ड रखना पड़ सकता है, जैसे सहमति का प्रमाण।",
            "bullets": []
          },
          {
            "heading": "आपके विकल्प",
            "text": "",
            "bullets": [
              "अपनी जानकारी देखना और डाउनलोड करना: सेटिंग्स में “मेरा डेटा डाउनलोड करें” का उपयोग करें।",
              "किसी केस की वैकल्पिक सहमति वापस लेना: सेटिंग्स → गोपनीयता और सहमति।",
              "अपनी भाषा बदलना: प्रोफ़ाइल और सेटिंग्स में, कभी भी।",
              "अपनी जानकारी सुधारने या हटाने, या खाता बंद करने के लिए कहना: नीचे दिए विवरण पर हमसे संपर्क करें।",
              "शिकायत: पहले हमसे संपर्क करें। भारत का डेटा संरक्षण बोर्ड शुरू होने पर आप उससे भी संपर्क कर सकते हैं।"
            ]
          },
          {
            "heading": "बच्चे",
            "text": "Daavios वयस्कों के लिए है। यदि आप किसी बच्चे का बिल या रिकॉर्ड अपलोड करते हैं, तो आपको उस बच्चे का माता-पिता या कानूनी अभिभावक होना चाहिए।",
            "bullets": []
          },
          {
            "heading": "यह चिकित्सा या कानूनी सलाह नहीं है",
            "text": "Daavios बिल के बारे में आपके निर्णयों में सहायता करता है। यह चिकित्सा, कानूनी या बीमा संबंधी सलाह नहीं देता, और अस्पताल या बीमा कंपनी के साथ किसी नतीजे की गारंटी नहीं देता।",
            "bullets": []
          },
          {
            "heading": "इस नीति में बदलाव",
            "text": "यदि हम इस नीति में कोई ऐसा बदलाव करते हैं जो आपके लिए मायने रखता है, तो हम ऊपर का संस्करण और तारीख़ अपडेट करेंगे और ऐप में आपको बताएँगे।",
            "bullets": []
          }
        ]
      }
    ]
  },
  {
    "key": "terms",
    "title": "Terms of Service",
    "path": "/terms",
    "fields": [
      {
        "name": "title",
        "label": "Heading",
        "type": "text",
        "default": "Terms of Service"
      },
      {
        "name": "updated",
        "label": "Version and date line",
        "type": "text",
        "default": "Draft version 0.1 · 17 December 2026"
      },
      {
        "name": "notice",
        "label": "Notice shown at the top",
        "type": "textarea",
        "default": "This is a working draft that has not yet had legal review. Clear this box once it has.",
        "max": 600
      },
      {
        "name": "intro",
        "label": "Introduction",
        "type": "textarea",
        "default": "These terms apply when you use the Daavios website and service. Please read them with our Privacy Policy."
      },
      {
        "name": "sections",
        "label": "Sections",
        "type": "group",
        "fields": [
          {
            "name": "heading",
            "label": "Heading",
            "type": "text",
            "default": ""
          },
          {
            "name": "text",
            "label": "Paragraphs",
            "type": "textarea",
            "default": "",
            "help": "Leave a blank line between paragraphs"
          },
          {
            "name": "bullets",
            "label": "Bullet points",
            "type": "lines",
            "default": [],
            "help": "One per line",
            "max": 60
          }
        ],
        "default": [
          {
            "heading": "What Daavios does",
            "text": "Daavios reviews hospital bills against the records you provide, points out charges that are supported, unclear or inconsistent, and helps you prepare questions for a hospital or insurer.",
            "bullets": []
          },
          {
            "heading": "What it is not",
            "text": "Daavios gives bill review and decision support only. It is not medical, legal, insurance or financial advice. A flagged item is not proof of an error or wrongdoing. We do not guarantee savings, refunds or any outcome. Never delay emergency or necessary medical care to review a bill.",
            "bullets": []
          },
          {
            "heading": "Your account",
            "text": "",
            "bullets": [
              "You must be an adult to create an account.",
              "Give accurate information and keep your password private.",
              "Tell us if you think someone else has used your account."
            ]
          },
          {
            "heading": "Documents you upload",
            "text": "",
            "bullets": [
              "Upload only documents that are yours, or that you have permission to share, such as those of a child you are the guardian of or a relative who has agreed.",
              "Do not upload anything unlawful or harmful, including files containing malicious code.",
              "You keep your rights in your documents. You allow us to process them to provide the service."
            ]
          },
          {
            "heading": "Reports and letters",
            "text": "Reports and draft letters are based on the documents available at the time. Check them before relying on or sending them. You decide whether, when and how to contact a hospital or insurer. We do not contact them for you without your approval.",
            "bullets": []
          },
          {
            "heading": "Fees",
            "text": "Where a fee applies, such as for expert review, it is shown before you pay.",
            "bullets": []
          },
          {
            "heading": "Acceptable use",
            "text": "",
            "bullets": [
              "Do not try to access other people's information.",
              "Do not disrupt, probe or overload the service.",
              "Do not use the service to harass anyone or to make claims you know to be false."
            ]
          },
          {
            "heading": "Ending your use",
            "text": "You can delete your account at any time. We may suspend an account that breaks these terms.",
            "bullets": []
          },
          {
            "heading": "Changes",
            "text": "If we change these terms in a way that matters to you, we will update the date at the top and tell you in the app.",
            "bullets": []
          },
          {
            "heading": "Law and contact",
            "text": "These terms are governed by the laws of India. Nothing in them limits rights you have as a consumer under Indian law. Questions can be sent through our Contact page.",
            "bullets": []
          }
        ]
      }
    ]
  }
];

export const pageDef = (key: string) => PAGES.find((page) => page.key === key);
export const pageContent = (key: PageKey, stored?: Content) => mergeContent(pageDef(key)!.fields, stored);
