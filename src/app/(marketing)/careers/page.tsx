import type { Metadata } from "next";
import Link from "next/link";
import { Block, PageShell, Prose } from "@/components/landing/PageShell";
import type { Content } from "@/lib/cms/schema";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({ title: "Careers", description: "Current job openings and internships at Daavios, with online applications.", path: "/careers" });

function Openings({ items }: { items: Content[] }) {
  return (
    <ul className="grid gap-4">
      {items.map((job) => (
        <li key={job.id} className="relative rounded-3xl border border-forest/10 bg-white p-6 transition-shadow hover:shadow-[0_18px_40px_rgba(22,78,64,0.12)]">
          <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal">{[job.kind, job.department, job.location].filter(Boolean).join(" · ")}</p>
          <h3 className="mt-2 text-xl font-bold text-ink"><Link href={`/careers/${encodeURIComponent(job.id)}`} className="after:absolute after:inset-0">{job.title}</Link></h3>
          <p className="mt-2 text-[15px] leading-7 text-ink-muted">{job.summary}</p>
          <p className="mt-3 text-sm font-semibold text-forest" aria-hidden="true">View and apply →</p>
        </li>
      ))}
    </ul>
  );
}

export default async function CareersPage() {
  const [c, jobs] = await Promise.all([getPageContent("careersPage"), listEntries("jobs")]);
  const internships = jobs.filter((job) => job.kind === "Internship");
  const others = jobs.filter((job) => job.kind !== "Internship");
  return (
    <PageShell eyebrow={c.eyebrow} title={c.title} intro={c.intro}>
      {c.why ? <Block title={c.whyTitle}><Prose text={c.why} /></Block> : null}
      {jobs.length ? null : <Block><p className="rounded-3xl border border-forest/10 bg-white p-6 text-ink-muted">{c.emptyText}</p></Block>}
      {others.length ? <Block id="jobs" title={c.jobsTitle}><Openings items={others} /></Block> : null}
      {internships.length ? <Block id="internships" title={c.internshipsTitle}><Openings items={internships} /></Block> : null}
    </PageShell>
  );
}
