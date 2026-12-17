// Testimonial and partner cards, shared by the home page and their own pages.
import { Star } from "lucide-react";
import type { Content } from "@/lib/cms/schema";

export function Stars({ rating }: { rating: number }) {
  return (
    <span role="img" aria-label={`${rating} out of 5`} className="inline-flex gap-0.5 text-[#b87d14]">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} size={16} aria-hidden="true" fill={n <= rating ? "currentColor" : "none"} />)}
    </span>
  );
}

export function TestimonialCard({ item }: { item: Content }) {
  return (
    <figure className="flex h-full flex-col rounded-3xl border border-forest/10 bg-white p-6">
      {item.rating ? <Stars rating={Number(item.rating)} /> : null}
      <blockquote className="mt-3 text-[15px] leading-7 text-ink">“{item.quote}”</blockquote>
      <figcaption className="mt-auto flex items-center gap-3 pt-5">
        {/* eslint-disable-next-line @next/next/no-img-element -- uploaded pictures of unknown size */}
        {item.photo ? <img src={item.photo} alt="" loading="lazy" className="h-10 w-10 rounded-full object-cover" /> : null}
        <span className="text-sm">
          <span className="block font-bold text-ink">{item.name}</span>
          {item.context ? <span className="block text-ink-muted">{item.context}</span> : null}
        </span>
      </figcaption>
    </figure>
  );
}

export function PartnerLogos({ items }: { items: Content[] }) {
  return (
    <ul className="mt-10 flex flex-wrap items-center justify-center gap-4">
      {items.map((item) => (
        <li key={item.id} className="grid h-20 min-w-40 place-items-center rounded-2xl border border-forest/10 bg-ivory px-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- uploaded logos of unknown size */}
          {item.logo ? <img src={item.logo} alt={item.name} loading="lazy" className="max-h-12 max-w-32 object-contain" /> : <span className="text-sm font-bold text-ink">{item.name}</span>}
        </li>
      ))}
    </ul>
  );
}
