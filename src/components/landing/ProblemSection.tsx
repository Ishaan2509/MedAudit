import { CircleHelp, FileSearch, ReceiptText, Umbrella } from "lucide-react";
import { Container, SectionHeading } from "./ui";

const PROBLEMS = [
  {
    icon: ReceiptText,
    title: "Confusing hospital bills",
    body: "Itemised bills can run to dozens of pages, with abbreviated descriptions, unit quantities and repeated entries that are hard to read without a billing background.",
    tone: "bg-white",
  },
  {
    icon: Umbrella,
    title: "Insurance deductions",
    body: "Room-rent limits, exclusions, co-payments and other policy adjustments can reduce what your insurer pays, and the reasons are not always explained clearly.",
    tone: "bg-sage-soft",
  },
  {
    icon: FileSearch,
    title: "Charges that are hard to verify",
    body: "Checking whether medicines, investigations, procedures and consumables match what was ordered and given usually means comparing several separate documents.",
    tone: "bg-sage-soft",
  },
  {
    icon: CircleHelp,
    title: "No clear next step",
    body: "Even when something looks unclear, it is hard to know what to ask the hospital or insurer, or which records would help answer the question.",
    tone: "bg-white",
  },
] as const;

export function ProblemSection() {
  return (
    <section aria-labelledby="problem-title" className="py-20 sm:py-24">
      <Container>
        <SectionHeading
          id="problem-title"
          eyebrow="Why MedAudit exists"
          title="Medical bills are hard to understand, even for careful readers."
          intro="Most questions about a bill are reasonable ones, and most charges have an explanation. What is missing is an easy way to connect each charge to the records behind it."
        />
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {PROBLEMS.map(({ icon: Icon, title, body, tone }, index) => (
            <article key={title} className={`reveal group relative overflow-hidden rounded-3xl border border-forest/10 p-7 sm:p-8 ${tone}`}>
              <span className="absolute right-6 top-6 text-5xl font-extrabold text-forest/[0.06]" aria-hidden="true">0{index + 1}</span>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white" aria-hidden="true">
                <Icon size={22} />
              </span>
              <h3 className="mt-6 text-xl font-bold text-ink">{title}</h3>
              <p className="mt-3 max-w-md leading-7 text-ink-muted">{body}</p>
            </article>
          ))}
        </div>
      </Container>
    </section>
  );
}
