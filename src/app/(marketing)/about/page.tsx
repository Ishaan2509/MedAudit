import type { Metadata } from "next";
import Link from "next/link";
import { Block, PageShell, Prose } from "@/components/landing/PageShell";
import { JsonLd } from "@/components/seo/JsonLd";
import { GUIDE } from "@/lib/guide";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { ORGANIZATION_ID, absoluteUrl, breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "About us", description: "Why Daavios exists, our mission and vision, and the principles behind evidence-backed medical bill reviews for patients in India.", path: "/about" });

const card = "rounded-3xl border border-forest/10 bg-white p-6";
const link = "font-semibold text-forest underline underline-offset-4";

export default async function AboutPage() {
  const [c, team, journey, achievements] = await Promise.all([getPageContent("about"), listEntries("team"), listEntries("milestones"), listEntries("achievements")]);
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      <JsonLd data={graph(organization, { "@type": "AboutPage", url: absoluteUrl("/about"), name: "About Daavios", about: { "@id": ORGANIZATION_ID } }, breadcrumbs([{ name: "About", path: "/about" }]))} />
      {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of unknown size */}
      {c.image ? <img src={c.image} alt={c.imageAlt} className="mt-10 aspect-[21/9] w-full rounded-3xl object-cover" /> : null}
      {c.background ? (
        <Block title={c.backgroundTitle}>
          <Prose text={c.background} />
          <p className="mt-4"><Link href={GUIDE.path} className={link}>{GUIDE.title}</Link></p>
        </Block>
      ) : null}
      <Block>
        <div className="grid gap-5 md:grid-cols-2">
          {[[c.missionTitle, c.mission], [c.visionTitle, c.vision]].filter(([, text]) => text).map(([title, text]) => (
            <div key={title} className={card}>
              <h2 className="text-xl font-bold text-ink">{title}</h2>
              <p className="mt-3 leading-7 text-ink-muted">{text}</p>
            </div>
          ))}
        </div>
      </Block>
      {c.principles.length ? (
        <Block title={c.principlesTitle}>
          <ul className="max-w-2xl list-disc space-y-2 pl-5 leading-7 text-ink-muted">{(c.principles as string[]).map((item) => <li key={item}>{item}</li>)}</ul>
        </Block>
      ) : null}
      {team.length ? (
        <Block id="team" title={c.teamTitle}>
          {c.teamIntro ? <p className="mb-5 max-w-2xl leading-7 text-ink-muted">{c.teamIntro}</p> : null}
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {team.map((person) => (
              <li key={person.id} className={card}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {person.photo ? <img src={person.photo} alt="" loading="lazy" className="mb-4 h-24 w-24 rounded-full object-cover" /> : null}
                <h3 className="text-lg font-bold text-ink">{person.name}</h3>
                <p className="text-sm font-semibold text-teal">{person.role}</p>
                {person.bio ? <p className="mt-2 text-sm leading-6 text-ink-muted">{person.bio}</p> : null}
                {person.linkedin ? <a href={person.linkedin} target="_blank" rel="noopener noreferrer" className={`mt-3 inline-block text-sm ${link}`}>LinkedIn<span className="sr-only"> profile of {person.name}</span></a> : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      {journey.length ? (
        <Block id="journey" title={c.journeyTitle}>
          <ol className="max-w-2xl border-l-2 border-forest/15 pl-6">
            {journey.map((step) => (
              <li key={step.id} className="pb-7 last:pb-0">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal">{step.when}</p>
                <h3 className="mt-1 text-lg font-bold text-ink">{step.title}</h3>
                {step.description ? <p className="mt-1 leading-7 text-ink-muted">{step.description}</p> : null}
              </li>
            ))}
          </ol>
        </Block>
      ) : null}
      {achievements.length ? (
        <Block id="achievements" title={c.achievementsTitle}>
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.map((item) => (
              <li key={item.id} className={card}>
                {item.figure ? <p className="text-3xl font-extrabold text-forest">{item.figure}</p> : null}
                <h3 className="mt-1 font-bold text-ink">{item.title}</h3>
                {item.description ? <p className="mt-2 text-sm leading-6 text-ink-muted">{item.description}</p> : null}
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      <Block>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/services" className={link}>Our services</Link>
          <Link href="/careers" className={link}>Work with us</Link>
          <Link href="/contact" className={link}>Contact us</Link>
        </p>
      </Block>
    </PageShell>
  );
}
