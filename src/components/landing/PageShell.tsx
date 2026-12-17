import { paragraphs } from "@/lib/cms/schema";
import { Container, Eyebrow } from "./ui";

/** Heading and introduction shared by the website's content pages. */
export function PageShell({ eyebrow, title, intro, children }: { eyebrow: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <Container className="py-16 sm:py-24">
      <header className="max-w-2xl">
        <Eyebrow>{eyebrow}</Eyebrow>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
        {intro ? <p className="mt-4 text-base leading-7 text-ink-muted sm:text-lg sm:leading-8">{intro}</p> : null}
      </header>
      {children}
    </Container>
  );
}

export function Block({ id, title, children }: { id?: string; title?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-14 scroll-mt-28">
      {title ? <h2 className="text-2xl font-bold tracking-tight text-ink">{title}</h2> : null}
      <div className={title ? "mt-5" : undefined}>{children}</div>
    </section>
  );
}

export function Prose({ text }: { text: string }) {
  return <div className="max-w-2xl space-y-4 text-base leading-8 text-ink-muted">{paragraphs(text).map((part) => <p key={part} className="whitespace-pre-line">{part}</p>)}</div>;
}
