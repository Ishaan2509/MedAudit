import type { Metadata } from "next";
import Link from "next/link";
import { Hero } from "@/components/landing/Hero";
import { ProblemSection } from "@/components/landing/ProblemSection";
import { HowItWorks } from "@/components/landing/HowItWorks";
import { VideoSlot } from "@/components/landing/VideoSlot";
import { Features } from "@/components/landing/Features";
import { SampleReport } from "@/components/landing/SampleReport";
import { Privacy } from "@/components/landing/Privacy";
import { Audience } from "@/components/landing/Audience";
import { Faq } from "@/components/landing/Faq";
import { FinalCta } from "@/components/landing/FinalCta";
import { Container, SectionHeading } from "@/components/landing/ui";
import { PartnerLogos, TestimonialCard } from "@/components/landing/Showcase";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { HOME_TITLE, ORGANIZATION_ID, SITE_DESCRIPTION, SITE_NAME, WEBSITE_ID, absoluteUrl, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({ title: HOME_TITLE, description: SITE_DESCRIPTION, path: "/" }),
  title: { absolute: HOME_TITLE },
};

const video = {
  "@type": "VideoObject",
  name: "How Daavios checks a hospital bill",
  description: "A short walkthrough with a fictional patient, from uploading a hospital bill to reviewing the findings and drafting a letter.",
  thumbnailUrl: absoluteUrl("/onboarding/daavios-onboarding-poster.jpg"),
  contentUrl: absoluteUrl("/onboarding/daavios-onboarding.mp4"),
  uploadDate: "2026-12-17T22:09:11+05:30",
  duration: "PT2M34S",
  inLanguage: "en-IN",
};

const link = "font-semibold text-forest underline underline-offset-4";

export default async function LandingPage() {
  const [c, faqs, testimonials, partners] = await Promise.all([getPageContent("home"), listEntries("faqs"), listEntries("testimonials"), listEntries("partners")]);
  const homeFaqs = faqs.filter((item) => item.showOnHome);
  const structuredData = graph(
    organization,
    { "@type": "WebSite", "@id": WEBSITE_ID, url: absoluteUrl("/"), name: SITE_NAME, inLanguage: "en-IN", publisher: { "@id": ORGANIZATION_ID } },
    {
      "@type": "Service", name: "Daavios medical bill audit", serviceType: "Medical bill audit", url: absoluteUrl("/"), description: SITE_DESCRIPTION,
      provider: { "@id": ORGANIZATION_ID }, areaServed: { "@type": "Country", name: "India" }, audience: { "@type": "Audience", audienceType: "Patients and caregivers" },
    },
    { "@type": "FAQPage", mainEntity: homeFaqs.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) },
    // The video details describe the built-in walkthrough only.
    ...(c.videoUrl ? [] : [video]),
  );
  return (
    <>
      <JsonLd data={structuredData} />
      <Hero c={c} />
      <ProblemSection c={c} />
      {(c.usps as unknown[]).length ? (
        <section aria-labelledby="usp-title" className="bg-white py-20 sm:py-24">
          <Container>
            <SectionHeading id="usp-title" eyebrow={c.uspEyebrow} title={c.uspTitle} intro={c.uspIntro || undefined} align="center" />
            <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {(c.usps as { title: string; body: string }[]).map((item) => (
                <li key={item.title} className="reveal rounded-3xl border border-forest/10 bg-ivory p-6">
                  <h3 className="text-lg font-bold text-ink">{item.title}</h3>
                  <p className="mt-2 text-[15px] leading-7 text-ink-muted">{item.body}</p>
                </li>
              ))}
            </ul>
          </Container>
        </section>
      ) : null}
      <section aria-labelledby="who-title" className="py-20 sm:py-24">
        <Container>
          <SectionHeading id="who-title" eyebrow={c.aboutEyebrow} title={c.aboutTitle} intro={c.aboutIntro} align="center" />
          {c.aboutLink ? <p className="mt-6 text-center"><Link href="/about" className={link}>{c.aboutLink}</Link></p> : null}
        </Container>
      </section>
      <HowItWorks c={c} />
      <VideoSlot c={c} />
      <Features c={c} />
      <SampleReport c={c} />
      <Privacy c={c} />
      <Audience c={c} />
      {testimonials.length ? (
        <section aria-labelledby="says-title" className="py-20 sm:py-24">
          <Container>
            <SectionHeading id="says-title" eyebrow="Testimonials" title={c.testimonialsTitle} align="center" />
            <ul className="mt-12 grid gap-5 md:grid-cols-3">{testimonials.slice(0, 3).map((item) => <li key={item.id}><TestimonialCard item={item} /></li>)}</ul>
            <p className="mt-8 text-center"><Link href="/testimonials" className={link}>Read more experiences</Link></p>
          </Container>
        </section>
      ) : null}
      {partners.length ? (
        <section aria-labelledby="with-title" className="bg-white py-16">
          <Container>
            <SectionHeading id="with-title" eyebrow="Clients and partners" title={c.partnersTitle} align="center" />
            <PartnerLogos items={partners.slice(0, 8)} />
            <p className="mt-8 text-center"><Link href="/partners" className={link}>See all clients and partners</Link></p>
          </Container>
        </section>
      ) : null}
      {homeFaqs.length ? <Faq c={c} items={homeFaqs} /> : null}
      <FinalCta c={c} />
    </>
  );
}
