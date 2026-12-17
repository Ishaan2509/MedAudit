import { paragraphs, type Content } from "@/lib/cms/schema";

/** Headed blocks of paragraphs and bullets, used by the legal pages. */
export function Sections({ sections }: { sections: Content[] }) {
  return (
    <>
      {sections.map((section, index) => (
        <section key={index}>
          <h2>{section.heading}</h2>
          {paragraphs(section.text).map((text) => <p key={text} className="mt-3">{text}</p>)}
          {section.bullets?.length ? <ul className="mt-3 list-disc space-y-2 pl-6">{(section.bullets as string[]).map((item) => <li key={item}>{item}</li>)}</ul> : null}
        </section>
      ))}
    </>
  );
}
