import type { Metadata } from "next";
import { Block, PageShell, Prose } from "@/components/landing/PageShell";
import { Stars, TestimonialCard } from "@/components/landing/Showcase";
import { SecondaryButton } from "@/components/landing/ui";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Testimonials and success stories", description: "Customer feedback, ratings and experiences with Daavios, published with permission.", path: "/testimonials" });

export default async function TestimonialsPage() {
  const [c, all] = await Promise.all([getPageContent("testimonialsPage"), listEntries("testimonials")]);
  const stories = all.filter((item) => item.kind === "Success story");
  const reviews = all.filter((item) => item.kind !== "Success story");
  const rated = all.filter((item) => item.rating);
  const average = rated.reduce((sum, item) => sum + Number(item.rating), 0) / (rated.length || 1);
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      {rated.length ? (
        <p className="mt-6 flex flex-wrap items-center gap-3 text-ink">
          <Stars rating={Math.round(average)} />
          <span><strong>{average.toFixed(1)}</strong> out of 5, from {rated.length} published {rated.length === 1 ? "rating" : "ratings"}</span>
        </p>
      ) : null}
      {all.length ? null : <Block><p className="rounded-3xl border border-forest/10 bg-white p-6 text-ink-muted">{c.emptyText}</p></Block>}
      {stories.length ? (
        <Block title="Success stories">
          <ul className="space-y-6">
            {stories.map((item) => (
              <li key={item.id} className="grid gap-6 rounded-3xl border border-forest/10 bg-sage-soft p-6 sm:p-8 lg:grid-cols-[1fr_1.4fr]">
                <TestimonialCard item={item} />
                <Prose text={item.story} />
              </li>
            ))}
          </ul>
        </Block>
      ) : null}
      {reviews.length ? (
        <Block title="Reviews">
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{reviews.map((item) => <li key={item.id}><TestimonialCard item={item} /></li>)}</ul>
        </Block>
      ) : null}
      <Block>
        {c.disclaimer && all.length ? <p className="mb-5 text-sm text-ink-muted">{c.disclaimer}</p> : null}
        <SecondaryButton href="/contact">Share your experience</SecondaryButton>
      </Block>
    </PageShell>
  );
}
