import type { Content } from "@/lib/cms/schema";
import { CircleHelp, FileSearch, ReceiptText, Umbrella } from "lucide-react";
import { Container, SectionHeading } from "./ui";

const ICONS = [ReceiptText, Umbrella, FileSearch, CircleHelp];
const TONES = ["bg-white", "bg-sage-soft", "bg-sage-soft", "bg-white"];

export function ProblemSection({ c }: { c: Content }) {
  return (
    <section aria-labelledby="problem-title" className="py-20 sm:py-24">
      <Container>
        <SectionHeading
          id="problem-title"
          eyebrow={c.problemEyebrow}
          title={c.problemTitle}
          intro={c.problemIntro}
        />
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {(c.problems as Content[]).map(({ title, body }, index) => { const Icon = ICONS[index % 4]; return (
            <article key={title} className={`reveal group relative overflow-hidden rounded-3xl border border-forest/10 p-7 sm:p-8 ${TONES[index % 4]}`}>
              <span className="absolute right-6 top-6 text-5xl font-extrabold text-forest/[0.06]" aria-hidden="true">0{index + 1}</span>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white" aria-hidden="true">
                <Icon size={22} />
              </span>
              <h3 className="mt-6 text-xl font-bold text-ink">{title}</h3>
              <p className="mt-3 max-w-md leading-7 text-ink-muted">{body}</p>
            </article>
          ); })}
        </div>
      </Container>
    </section>
  );
}
