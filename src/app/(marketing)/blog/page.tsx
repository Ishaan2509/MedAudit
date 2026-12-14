import type { Metadata } from "next";
import Link from "next/link";
import { Container, Eyebrow } from "@/components/landing/ui";
import { PostCard } from "@/components/blog/PostCard";
import { listPublishedPosts } from "@/lib/server/api-bundle";
import type { BlogSummary } from "@/lib/blog";
import { JsonLd } from "@/components/seo/JsonLd";
import { ORGANIZATION_ID, absoluteUrl, breadcrumbs, graph, organization, pageMetadata } from "@/lib/seo";
import { GUIDE } from "@/lib/guide";

// Rendered for each visit, so a scheduled post appears at its time and drafts are never cached into a page.
export const dynamic = "force-dynamic";

export const metadata: Metadata = pageMetadata({ title: "Blog: hospital bills and insurance", description: "Plain-language guides to hospital bills, insurance deductions and patient rights in India.", path: "/blog" });

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  let posts: BlogSummary[] = [];
  let unavailable = false;
  try { posts = await listPublishedPosts(); } catch (error) { console.error(`[blog] ${error instanceof Error ? error.message : String(error)}`); unavailable = true; }
  const categories = [...new Set(posts.map((post) => post.category))].sort();
  const shown = category ? posts.filter((post) => post.category === category) : posts;
  const chip = (active: boolean) => `rounded-full px-4 py-2 text-sm font-semibold ${active ? "bg-forest text-white" : "border border-forest/20 bg-white text-forest hover:bg-sage-soft"}`;
  return (
    <Container className="py-16 sm:py-24">
      <JsonLd data={graph(organization, {
        "@type": "Blog", url: absoluteUrl("/blog"), name: "MedAudit Blog", inLanguage: "en-IN", publisher: { "@id": ORGANIZATION_ID },
        blogPost: posts.map((post) => ({ "@type": "BlogPosting", headline: post.title, url: absoluteUrl(`/blog/${encodeURIComponent(post.slug)}`), datePublished: post.publishAt })),
      }, breadcrumbs([{ name: "Blog", path: "/blog" }]))} />
      <header className="max-w-2xl">
        <Eyebrow>MedAudit Blog</Eyebrow>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Understand your medical bill</h1>
        <p className="mt-4 text-base leading-7 text-ink-muted">Plain-language guides to hospital bills, insurance deductions and patient rights.</p>
        <p className="mt-3 text-sm"><Link href={GUIDE.path} className="font-semibold text-forest underline underline-offset-4">Start here: {GUIDE.title}</Link></p>
      </header>
      {categories.length > 1 ? (
        <nav aria-label="Categories" className="mt-8 flex flex-wrap gap-2">
          <Link href="/blog" className={chip(!category)} aria-current={!category ? "page" : undefined}>All</Link>
          {categories.map((name) => <Link key={name} href={`/blog?category=${encodeURIComponent(name)}`} className={chip(category === name)} aria-current={category === name ? "page" : undefined}>{name}</Link>)}
        </nav>
      ) : null}
      {shown.length ? (
        <ul className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{shown.map((post) => <li key={post.id}><PostCard post={post} /></li>)}</ul>
      ) : (
        <p className="mt-10 rounded-2xl border border-forest/10 bg-white p-6 text-sm text-ink-muted">
          {unavailable ? "The blog is temporarily unavailable. Please try again shortly." : category ? "No articles in this category yet." : "No articles yet. Please check back soon."}
        </p>
      )}
    </Container>
  );
}
