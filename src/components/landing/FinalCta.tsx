import { Container, PrimaryButton, SecondaryButton } from "./ui";
import { ROUTES } from "./site";

export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="pb-20 sm:pb-24">
      <Container>
        <div className="reveal relative overflow-hidden rounded-[32px] bg-sage-soft px-6 py-14 text-center sm:px-12 sm:py-20">
          <div aria-hidden="true" className="pointer-events-none absolute -left-20 -top-20 h-64 w-64 rounded-full border border-forest/15" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -right-10 h-72 w-72 rounded-full border border-forest/15" />
          <h2 id="cta-title" className="relative mx-auto max-w-2xl text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-[2.6rem]">
            Don&apos;t let confusing medical bills leave you guessing.
          </h2>
          <p className="relative mx-auto mt-5 max-w-xl text-lg leading-8 text-ink-muted">
            Get a clearer understanding of your hospital charges with evidence-backed medical bill reviews.
          </p>
          <div className="relative mt-9 flex flex-col justify-center gap-3 sm:flex-row">
            <PrimaryButton href={ROUTES.signup}>Start Your Bill Review</PrimaryButton>
            <SecondaryButton href="/#how-it-works">Learn How It Works</SecondaryButton>
          </div>
        </div>
      </Container>
    </section>
  );
}
