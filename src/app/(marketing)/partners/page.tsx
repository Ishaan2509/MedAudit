import type { Metadata } from "next";
import { Block, PageShell } from "@/components/landing/PageShell";
import { SecondaryButton } from "@/components/landing/ui";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Clients and partners", description: "The clients, business partners, alliances and collaborations Daavios works with.", path: "/partners" });

const GROUPS = [["Client", "Our clients"], ["Business partner", "Business partners"], ["Strategic alliance", "Strategic alliances"], ["Collaboration", "Collaborations"]] as const;

export default async function PartnersPage() {
  const [c, partners] = await Promise.all([getPageContent("partnersPage"), listEntries("partners")]);
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      {partners.length ? null : <Block><p className="rounded-3xl border border-forest/10 bg-white p-6 text-ink-muted">{c.emptyText}</p></Block>}
      {GROUPS.map(([kind, title]) => {
        const group = partners.filter((item) => item.kind === kind);
        return group.length ? (
          <Block key={kind} title={title}>
            <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {group.map((item) => (
                <li key={item.id} className="rounded-3xl border border-forest/10 bg-white p-6">
                  {/* eslint-disable-next-line @next/next/no-img-element -- uploaded logos of unknown size */}
                  {item.logo ? <img src={item.logo} alt="" loading="lazy" className="mb-4 h-14 max-w-40 object-contain" /> : null}
                  <h3 className="text-lg font-bold text-ink">{item.name}</h3>
                  {item.description ? <p className="mt-2 text-sm leading-6 text-ink-muted">{item.description}</p> : null}
                  {item.website ? <a href={item.website} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-semibold text-forest underline underline-offset-4">Visit website<span className="sr-only"> of {item.name}</span></a> : null}
                </li>
              ))}
            </ul>
          </Block>
        ) : null;
      })}
      <Block>
        {c.ctaText ? <p className="mb-4 text-ink-muted">{c.ctaText}</p> : null}
        <SecondaryButton href="/contact?topic=Partnership">Talk to us about partnering</SecondaryButton>
      </Block>
    </PageShell>
  );
}
