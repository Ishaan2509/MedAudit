import type { Content } from "@/lib/cms/schema";
import { FileCheck2, ListChecks, ScanSearch, Upload } from "lucide-react";
import { Container, SectionHeading } from "./ui";
import { OUTCOMES } from "./outcomes";
import { JourneyScroller } from "./JourneyScroller";

const ICONS = [Upload, ScanSearch, ListChecks, FileCheck2];

export function HowItWorks({ c }: { c: Content }) {
  return (
    <section id="how-it-works" aria-labelledby="how-title" className="bg-white py-20 sm:py-24">
      <Container>
        <SectionHeading id="how-title" eyebrow={c.howEyebrow} title={c.howTitle} intro={c.howIntro} />
        <JourneyScroller
          steps={(c.steps as Content[]).map((step, index) => {
            const Icon = ICONS[index % 4];
            return { icon: <Icon size={20} />, title: step.title, body: <StepBody body={step.body} points={step.points ?? []} index={index} /> };
          })}
        />
      </Container>
    </section>
  );
}

/** The first step lists what can be uploaded as chips, the third shows the four audit outcomes. */
function StepBody({ body, points, index }: { body: string; points: string[]; index: number }) {
  return (
    <>
      <p>{body}</p>
      {points.length && index === 0 ? (
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {points.map((item) => <li key={item} className="rounded-full bg-ivory px-2.5 py-1 text-xs text-ink">{item}</li>)}
        </ul>
      ) : points.length ? (
        <ul className="mt-3 space-y-1.5 text-sm text-ink">
          {points.map((item) => (
            <li key={item} className="flex gap-2">
              <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-forest" aria-hidden="true" />
              {item}
            </li>
          ))}
        </ul>
      ) : null}
      {index === 2 ? (
        <>
          <ul className="mt-4 space-y-2">
            {OUTCOMES.map((outcome) => (
              <li key={outcome.key} className="flex items-center gap-2 text-sm text-ink">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${outcome.dot}`} aria-hidden="true" />
                {outcome.label}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-5">These are audit outcomes about the documents, not accusations of wrongdoing.</p>
        </>
      ) : null}
    </>
  );
}
