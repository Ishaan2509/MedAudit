import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApplyForm } from "@/components/site/ApplyForm";
import { Block, PageShell, Prose } from "@/components/landing/PageShell";
import { blogDate } from "@/lib/blog";
import { getPageContent, listEntries } from "@/lib/server/api-bundle";
import { pageMetadata } from "@/lib/seo";

type Props = { params: Promise<{ id: string }> };
const find = async (params: Props["params"]) => {
  const { id } = await params;
  return (await listEntries("jobs")).find((job) => job.id === id);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const job = await find(params);
  return job ? pageMetadata({ title: `${job.title} (${job.location})`, description: job.summary, path: `/careers/${encodeURIComponent(job.id)}` }) : { title: "Opening not found", robots: { index: false } };
}

export default async function JobPage({ params }: Props) {
  const job = await find(params);
  if (!job) notFound();
  const c = await getPageContent("careersPage");
  return (
    <PageShell eyebrow={[job.kind, job.department, job.location].filter(Boolean).join(" · ")} title={job.title} intro={job.summary}>
      <p className="mt-4 text-sm"><Link href="/careers" className="font-semibold text-teal">← All openings</Link></p>
      {job.pay || job.closingDate ? (
        <p className="mt-4 text-sm text-ink-muted">
          {[job.pay, job.closingDate ? `Applications close on ${blogDate(`${job.closingDate}T12:00:00Z`)}` : ""].filter(Boolean).join(" · ")}
        </p>
      ) : null}
      {job.description ? <Block title="About the role"><Prose text={job.description} /></Block> : null}
      {([["What you will do", job.responsibilities], ["What we are looking for", job.requirements]] as const).map(([title, list]) =>
        list.length ? (
          <Block key={title} title={title}>
            <ul className="max-w-2xl list-disc space-y-2 pl-5 leading-7 text-ink-muted">{(list as string[]).map((item) => <li key={item}>{item}</li>)}</ul>
          </Block>
        ) : null,
      )}
      <Block id="apply" title="Apply online">
        <ApplyForm jobId={job.id} consent={c.consent} success={c.success} />
      </Block>
    </PageShell>
  );
}
