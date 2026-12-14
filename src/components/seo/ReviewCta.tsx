import { PrimaryButton } from "@/components/landing/ui";
import { ROUTES } from "@/components/landing/site";

/** The next step for someone who arrived from a search result on an article or guide. */
export function ReviewCta() {
  return (
    <aside aria-label="Review your own bill" className="mt-8 rounded-3xl bg-sage-soft p-6 sm:p-8">
      <p className="text-xl font-bold text-ink">Have a hospital bill you are unsure about?</p>
      <p className="mt-2 text-sm leading-6 text-ink-muted">Upload it with your records and see which charges are supported and which are worth asking about.</p>
      <div className="mt-5"><PrimaryButton href={ROUTES.signup}>Review My Medical Bill</PrimaryButton></div>
    </aside>
  );
}
