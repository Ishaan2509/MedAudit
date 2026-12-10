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

const TITLE = "MedAudit — Understand Your Medical Bills";
const DESCRIPTION =
  "Medical bill audit for patients in India. Upload your hospital bill and records for an evidence-backed hospital bill review, help with health insurance claim deductions, and clear next steps.";

export const metadata: Metadata = {
  title: { absolute: TITLE },
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "MedAudit",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
};

export default function LandingPage() {
  return (
    <>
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
