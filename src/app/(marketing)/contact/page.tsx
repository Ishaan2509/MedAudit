import type { Metadata } from "next";
import Link from "next/link";
import { ContactForm } from "@/components/site/ContactForm";
import { PageShell, Prose } from "@/components/landing/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPageContent } from "@/lib/server/api-bundle";
import { breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Contact us", description: "Contact details, business address, customer support and an enquiry form for Daavios.", path: "/contact" });

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ topic?: string }> }) {
  const [{ topic }, c, site] = await Promise.all([searchParams, getPageContent("contactPage"), getPageContent("site")]);
  const details = [
    ["Email", site.email, `mailto:${site.email}`],
    ["Customer support", site.supportEmail, `mailto:${site.supportEmail}`],
    ["Phone", site.phone, `tel:${String(site.phone).replace(/[^+\d]/g, "")}`],
    ["Business address", site.address, site.mapUrl],
    ["Support hours", site.hours, ""],
  ].filter(([, value]) => value);
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      <JsonLd data={graph(organization, breadcrumbs([{ name: "Contact", path: "/contact" }]))} />
      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_1.3fr]">
        <section aria-labelledby="details-title">
          <h2 id="details-title" className="text-xl font-bold text-ink">{c.detailsTitle}</h2>
          {details.length ? (
            <dl className="mt-4 space-y-4">
              {details.map(([label, value, href]) => (
                <div key={label}>
                  <dt className="text-xs font-bold uppercase tracking-[0.12em] text-teal">{label}</dt>
                  <dd className="mt-1 whitespace-pre-line text-ink">{href ? <a href={href} className="underline underline-offset-4">{value}</a> : value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <div className="mt-6"><Prose text={c.supportInfo} /></div>
          <p className="mt-4"><Link href="/login" className="font-semibold text-forest underline underline-offset-4">Sign in to your account</Link></p>
          <p className="mt-2"><Link href="/faqs" className="font-semibold text-forest underline underline-offset-4">Frequently asked questions</Link></p>
        </section>
        <section aria-labelledby="form-title" className="rounded-3xl border border-forest/10 bg-white p-6 sm:p-8">
          <h2 id="form-title" className="text-xl font-bold text-ink">{c.formTitle}</h2>
          <ContactForm topics={c.topics} topic={topic} consent={c.consent} success={c.success} />
        </section>
      </div>
    </PageShell>
  );
}
