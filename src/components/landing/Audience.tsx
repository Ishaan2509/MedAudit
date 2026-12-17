import type { Content } from "@/lib/cms/schema";
import { HeartHandshake, ReceiptText, Umbrella } from "lucide-react";
import { Container, SectionHeading } from "./ui";

const ICONS = [ReceiptText, HeartHandshake, Umbrella];

export function Audience({ c }: { c: Content }) {
  return (
    <section id="for-patients" aria-labelledby="audience-title" className="bg-white py-20 sm:py-24">
      <Container>
        <SectionHeading
          id="audience-title"
          eyebrow={c.audienceEyebrow}
          title={c.audienceTitle}
          align="center"
        />
        <ul className="mt-12 grid gap-5 md:grid-cols-3">
          {(c.audiences as Content[]).map(({ title, body, points }, index) => { const Icon = ICONS[index % 3]; return (
            <li key={title} className="reveal flex flex-col rounded-3xl border border-forest/10 bg-ivory p-7">
              <Illustration index={index % 3}>
                <Icon size={28} aria-hidden="true" />
              </Illustration>
              <h3 className="mt-6 text-xl font-bold text-ink">{title}</h3>
              <p className="mt-2 leading-7 text-ink-muted">{body}</p>
              <ul className="mt-5 space-y-2 border-t border-forest/10 pt-5 text-sm text-ink">
                {(points as string[]).map((point) => (
                  <li key={point} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-hidden="true" />
                    {point}
                  </li>
                ))}
              </ul>
            </li>
          ); })}
        </ul>
      </Container>
    </section>
  );
}

/** Small abstract illustration: an icon tile with layered document shapes. Decorative only. */
function Illustration({ index, children }: { index: number; children: React.ReactNode }) {
  const accents = ["bg-sage-soft", "bg-[#f1e6d6]", "bg-[#dfe8ef]"];
  return (
    <div className="relative h-28 overflow-hidden rounded-2xl bg-white" aria-hidden="true">
      <span className={`absolute -right-6 -top-6 h-28 w-28 rounded-full ${accents[index]}`} />
      <span className="absolute bottom-4 right-6 h-14 w-11 rotate-6 rounded-md border border-forest/10 bg-white shadow-sm" />
      <span className="absolute bottom-5 right-12 h-14 w-11 -rotate-3 rounded-md border border-forest/10 bg-ivory shadow-sm">
        <span className="mx-2 mt-3 block h-1 rounded bg-forest/20" />
        <span className="mx-2 mt-1.5 block h-1 w-5 rounded bg-forest/15" />
        <span className="mx-2 mt-1.5 block h-1 rounded bg-forest/15" />
      </span>
      <span className="absolute left-5 top-1/2 grid h-14 w-14 -translate-y-1/2 place-items-center rounded-2xl bg-forest text-white">{children}</span>
    </div>
  );
}
