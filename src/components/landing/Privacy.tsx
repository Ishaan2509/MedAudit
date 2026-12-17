import type { Content } from "@/lib/cms/schema";
import { Bot, Database, KeyRound, Trash2, Upload, UserCheck } from "lucide-react";
import Link from "next/link";
import { Container, SectionHeading } from "./ui";

/** Keep statements here to how the product actually works: no certification or guarantee claims. */
const ICONS = [Upload, KeyRound, UserCheck, Database, Trash2, Bot];

export function Privacy({ c }: { c: Content }) {
  return (
    <section id="privacy" aria-labelledby="privacy-title" className="py-20 sm:py-24">
      <Container>
        <div className="overflow-hidden rounded-[32px] bg-forest px-6 py-14 sm:px-12 sm:py-16">
          <SectionHeading
            id="privacy-title"
            tone="light"
            eyebrow={c.privacyEyebrow}
            title={c.privacyTitle}
            intro={c.privacyIntro}
          />
          <ul className="mt-12 grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {(c.privacyItems as Content[]).map(({ title, body }, index) => { const Icon = ICONS[index % ICONS.length]; return (
              <li key={title} className="reveal">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-white/10 text-sage-soft" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <h3 className="mt-4 text-base font-bold text-white">{title}</h3>
                <p className="mt-2 text-[15px] leading-7 text-[#d5e4dc]">{body}</p>
              </li>
            ); })}
          </ul>
          <p className="mt-12 border-t border-white/15 pt-6 text-sm text-[#d5e4dc]">
            {c.privacyNote}{" "}
            <Link href="/privacy" className="font-semibold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Read about our Privacy Policy</Link>
          </p>
        </div>
      </Container>
    </section>
  );
}
