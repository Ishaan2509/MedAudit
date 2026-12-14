import type { Metadata } from "next";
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
import { FAQS } from "@/components/landing/faqs";
import { JsonLd } from "@/components/seo/JsonLd";
import { HOME_TITLE, ORGANIZATION_ID, SITE_DESCRIPTION, SITE_NAME, WEBSITE_ID, absoluteUrl, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({ title: HOME_TITLE, description: SITE_DESCRIPTION, path: "/" }),
  title: { absolute: HOME_TITLE },
};

const video = {
  "@type": "VideoObject",
  name: "How MedAudit checks a hospital bill",
  description: "A short walkthrough with a fictional patient, from uploading a hospital bill to reviewing the findings and drafting a letter.",
  thumbnailUrl: absoluteUrl("/onboarding/medaudit-onboarding-poster.jpg"),
  contentUrl: absoluteUrl("/onboarding/medaudit-onboarding.mp4"),
  uploadDate: "2026-12-11T01:41:44+05:30",
  duration: "PT2M35S",
  inLanguage: "en-IN",
};

const structuredData = graph(
  organization,
  { "@type": "WebSite", "@id": WEBSITE_ID, url: absoluteUrl("/"), name: SITE_NAME, inLanguage: "en-IN", publisher: { "@id": ORGANIZATION_ID } },
  {
    "@type": "Service", name: "MedAudit medical bill audit", serviceType: "Medical bill audit", url: absoluteUrl("/"), description: SITE_DESCRIPTION,
    provider: { "@id": ORGANIZATION_ID }, areaServed: { "@type": "Country", name: "India" }, audience: { "@type": "Audience", audienceType: "Patients and caregivers" },
  },
  { "@type": "FAQPage", mainEntity: FAQS.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  video,
);

export default function LandingPage() {
  return (
    <>
      <JsonLd data={structuredData} />
      <Hero />
      <ProblemSection />
      <HowItWorks />
      <VideoSlot />
      <Features />
      <SampleReport />
      <Privacy />
      <Audience />
      <Faq />
      <FinalCta />
    </>
  );
}
