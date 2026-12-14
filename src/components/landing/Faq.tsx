import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { GUIDE } from "@/lib/guide";
import { Container, SectionHeading } from "./ui";
import { FAQS } from "./faqs";

/** Accordion built on native <details>/<summary>: keyboard and screen-reader support with no JavaScript. */

export function Faq() {
  return (
    <section id="faqs" aria-labelledby="faq-title" className="py-20 sm:py-24">
      <Container className="grid gap-12 lg:grid-cols-[1fr_1.6fr]">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <SectionHeading
            id="faq-title"
            eyebrow="Frequently asked questions"
            title="Honest answers, before you upload anything."
            intro="If your question is not answered here, sign in and ask from your case. We would rather explain than overpromise."
          />
          <p className="mt-5 text-sm">
            <Link href={GUIDE.path} className="font-semibold text-forest underline underline-offset-4">Read the guide: {GUIDE.title}</Link>
          </p>
        </div>
        <div className="divide-y divide-forest/10 rounded-3xl border border-forest/10 bg-white">
          {FAQS.map((item) => (
            <details key={item.q} className="group px-6 sm:px-7 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-left font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest">
                <h3 className="text-[15px] font-semibold sm:text-base">{item.q}</h3>
                <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-forest transition-transform group-open:rotate-180 motion-reduce:transition-none" />
              </summary>
              <p className="pb-6 pr-6 text-[15px] leading-7 text-ink-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </Container>
    </section>
  );
}
