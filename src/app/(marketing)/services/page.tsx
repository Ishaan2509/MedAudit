import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { Block, PageShell, Prose } from "@/components/landing/PageShell";
import { PrimaryButton, SecondaryButton } from "@/components/landing/ui";
import { ROUTES } from "@/components/landing/site";
import { JsonLd } from "@/components/seo/JsonLd";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";
import { priceFor } from "@/lib/server/pricing";

export const metadata: Metadata = pageMetadata({ title: "Services and pricing", description: "Medical bill audit, insurance claim review, expert review and guided next steps: what each Daavios service includes.", path: "/services" });

export default async function ServicesPage() {
  const [c, listed] = await Promise.all([getPageContent("servicesPage"), listEntries("services")]);
  // Every service shows a price: what an admin typed, otherwise Free (or the live expert-review fee).
  const services = listed.map((item) => { const { price, note } = priceFor(item); return Object.assign({}, item, { price, priceNote: note }); });
  const priced = services;
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      <JsonLd data={graph(organization, breadcrumbs([{ name: "Services", path: "/services" }]))} />
      {services.length > 1 ? (
        <nav aria-label="Services on this page" className="mt-8 flex flex-wrap gap-2">
          {services.map((item) => <a key={item.id} href={`#${item.id}`} className="rounded-full border border-forest/20 bg-white px-4 py-2 text-sm font-semibold text-forest hover:bg-sage-soft">{item.title}</a>)}
        </nav>
      ) : null}
      <div className="mt-10 space-y-6">
        {services.map((item) => (
          <article key={item.id} id={item.id} className="scroll-mt-28 overflow-hidden rounded-3xl border border-forest/10 bg-white">
            {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of unknown size */}
            {item.image ? <img src={item.image} alt={item.imageAlt} loading="lazy" className="aspect-[21/9] w-full object-cover" /> : null}
            <div className="grid gap-6 p-7 sm:p-9 lg:grid-cols-[1.3fr_1fr]">
              <div>
                <h2 className="text-2xl font-bold text-ink">{item.title}</h2>
                <p className="mt-3 font-semibold leading-7 text-ink">{item.summary}</p>
                <div className="mt-3"><Prose text={item.description} /></div>
              </div>
              <div>
                <ul className="space-y-2.5 text-[15px] text-ink">
                  {(item.features as string[]).map((feature) => (
                    <li key={feature} className="flex items-start gap-2.5"><CheckCircle2 size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-teal" />{feature}</li>
                  ))}
                </ul>
                {item.price ? <p className="mt-6 text-2xl font-extrabold text-forest">{item.price}</p> : null}
                {item.priceNote ? <p className="mt-1 text-sm text-ink-muted">{item.priceNote}</p> : null}
              </div>
            </div>
          </article>
        ))}
      </div>
      {priced.length || c.pricingNote ? (
        <Block id="pricing" title={c.pricingTitle}>
          {priced.length ? (
            <dl className="max-w-2xl divide-y divide-forest/10 rounded-3xl border border-forest/10 bg-white px-6">
              {priced.map((item) => (
                <div key={item.id} className="flex flex-wrap items-baseline justify-between gap-3 py-4">
                  <dt className="font-semibold text-ink">{item.title}</dt>
                  <dd className="font-bold text-forest">{item.price}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {c.pricingNote ? <p className="mt-4 max-w-2xl text-sm leading-6 text-ink-muted">{c.pricingNote}</p> : null}
        </Block>
      ) : null}
      <Block>
        <div className="flex flex-col gap-3 sm:flex-row">
          <PrimaryButton href={ROUTES.signup}>Review My Medical Bill</PrimaryButton>
          <SecondaryButton href="/contact">Ask a question</SecondaryButton>
        </div>
        <p className="mt-4 text-sm"><Link href="/faqs" className="font-semibold text-forest underline underline-offset-4">Read the frequently asked questions</Link></p>
      </Block>
    </PageShell>
  );
}
