import { Bot, Database, KeyRound, Trash2, Upload, UserCheck } from "lucide-react";
import Link from "next/link";
import { Container, SectionHeading } from "./ui";

/** Statements here describe how the product is designed to work. They deliberately avoid certification or guarantee claims. */
const ITEMS = [
  {
    icon: Upload,
    title: "How uploads are handled",
    body: "Documents are attached to your case and used to prepare your audit. Only PDF, JPG and PNG files are accepted, and files that are unsupported or too large are rejected before processing.",
  },
  {
    icon: KeyRound,
    title: "How access is controlled",
    body: "You sign in to see your cases. Patient accounts can see only their own cases and documents. Internal records, such as reviewer notes and reference data, are not shown to patient accounts. Internal access is limited to authorised MedAudit staff.",
  },
  {
    icon: UserCheck,
    title: "When analysts see your documents",
    body: "Trained MedAudit analysts may view your documents to review findings. Expert review is a separate consent that you can give or withdraw, and reviewer actions are recorded in an audit trail.",
  },
  {
    icon: Database,
    title: "How documents are stored",
    body: "Your documents and case records are stored in MedAudit's managed cloud database, accessed only through the MedAudit service. They are not made public.",
  },
  {
    icon: Trash2,
    title: "Retention and deletion",
    body: "You will be able to ask us to delete your documents. Our retention schedule, including any records we must keep, will be set out in our Privacy Policy before general availability.",
  },
  {
    icon: Bot,
    title: "How AI is used",
    body: "AI helps read documents and suggest findings. Arithmetic and applicable price rules are checked by fixed logic, and ambiguous or high-impact findings go to a human reviewer. AI output is never treated as a final decision.",
  },
] as const;

export function Privacy() {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="py-20 sm:py-24">
      <Container>
        <div className="overflow-hidden rounded-[32px] bg-forest px-6 py-14 sm:px-12 sm:py-16">
          <SectionHeading
            id="privacy-title"
            tone="light"
            eyebrow="Privacy, security and data protection"
            title="Your medical records are sensitive. We treat them that way."
            intro="Privacy is a core part of how MedAudit is built, not an afterthought. Here is plainly how your documents are handled."
          />
          <ul className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {ITEMS.map(({ icon: Icon, title, body }) => (
              <li key={title} className="reveal">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-sage-soft" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <h3 className="mt-4 text-base font-bold text-white">{title}</h3>
                <p className="mt-2 text-[15px] leading-7 text-[#d5e4dc]">{body}</p>
              </li>
            ))}
          </ul>
          <p className="mt-12 border-t border-white/15 pt-6 text-sm text-[#d5e4dc]">
            You stay in control: you choose what to upload, which consents to give, and whether anything is shared with a hospital or insurer.{" "}
            <Link href="/privacy" className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Read about our Privacy Policy</Link>
          </p>
        </div>
      </Container>
    </section>
  );
}
