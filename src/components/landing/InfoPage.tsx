import { Container, Eyebrow } from "./ui";

/** Simple text page used for About, Contact and the placeholder legal pages. */
export function InfoPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: React.ReactNode }) {
  return (
    <Container className="py-16 sm:py-24">
      <article className="mx-auto max-w-2xl">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
        <div className="mt-8 space-y-5 text-base leading-8 text-ink-muted [&_h2]:mt-10 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">{children}</div>
      </article>
    </Container>
  );
}

export function PlaceholderNotice({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-forest/30 bg-white p-5 text-sm leading-6 text-ink">{children}</p>;
}
