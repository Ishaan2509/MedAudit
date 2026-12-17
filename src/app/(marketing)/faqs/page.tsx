import type { Metadata } from "next";
import Link from "next/link";
import { FaqList } from "@/components/landing/Faq";
import { Block, PageShell } from "@/components/landing/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Frequently asked questions", description: "Answers about medical bill audits, insurance deductions, documents, privacy and human review at Daavios.", path: "/faqs" });

export default async function FaqsPage() {
  const [c, faqs] = await Promise.all([getPageContent("faqPage"), listEntries("faqs")]);
  const groups = [...new Set(faqs.map((item) => (item.category as string) || "General"))];
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      <JsonLd data={graph(organization, breadcrumbs([{ name: "FAQs", path: "/faqs" }]), { "@type": "FAQPage", mainEntity: faqs.map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })) })} />
      <div className="max-w-3xl">
        {groups.map((group) => (
          <Block key={group} title={groups.length > 1 ? group : undefined}>
            <FaqList items={faqs.filter((item) => ((item.category as string) || "General") === group)} />
          </Block>
        ))}
        <Block>
          <p className="text-ink-muted">{c.more} <Link href="/contact" className="font-semibold text-forest underline underline-offset-4">Contact us</Link></p>
        </Block>
      </div>
    </PageShell>
  );
}
