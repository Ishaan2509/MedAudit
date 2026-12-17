import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/landing/InfoPage";
import { Sections } from "@/components/landing/Sections";
import { getPageContent } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Terms of Service", description: "The terms that apply when you use the Daavios website and medical bill review service.", path: "/terms" });

export default async function TermsPage() {
  const c = await getPageContent("terms");
  return (
    <InfoPage eyebrow="Legal" title={c.title}>
      <p className="text-sm">{c.updated}</p>
      {c.notice ? <p className="rounded-2xl border border-dashed border-forest/30 bg-white p-5 text-sm leading-6 text-ink">{c.notice}</p> : null}
      <p>{c.intro}</p>
      <Sections sections={c.sections} />
      <p className="flex flex-wrap gap-x-6 gap-y-2">
        <Link href="/privacy" className="font-semibold text-forest underline underline-offset-4">Privacy Policy</Link>
        <Link href="/contact" className="font-semibold text-forest underline underline-offset-4">Contact us</Link>
      </p>
    </InfoPage>
  );
}
