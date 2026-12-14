import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Container } from "@/components/landing/ui";
import { ArticleBody } from "@/components/blog/ArticleBody";
import { PostCard } from "@/components/blog/PostCard";
import { JsonLd } from "@/components/seo/JsonLd";
import { ReviewCta } from "@/components/seo/ReviewCta";
import { ORGANIZATION_ID, SITE_NAME, absoluteUrl, breadcrumbs, graph, organization } from "@/lib/seo";
import { getPublishedPost, listPublishedPosts } from "@/lib/server/api-bundle";
import { blogDate, plainText, readingMinutes } from "@/lib/blog";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

const find = async (params: Props["params"]) => {
  const { slug } = await params;
  // Addresses in non-Latin scripts (for example Hindi titles) arrive percent-encoded.
  let decoded = slug;
  try { decoded = decodeURIComponent(slug); } catch { /* keep as sent */ }
  return getPublishedPost(decoded);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await find(params);
  if (!post) return { title: "Article not found", robots: { index: false } };
  const url = `/blog/${encodeURIComponent(post.slug)}`;
  return {
    title: post.title,
    description: post.excerpt,
    alternates: { canonical: url },
    openGraph: { type: "article", siteName: SITE_NAME, locale: "en_IN", title: post.title, description: post.excerpt, url, publishedTime: post.publishAt, modifiedTime: post.updatedAt, section: post.category, images: [post.image ? { url: absoluteUrl(post.image), alt: post.imageAlt } : "/opengraph-image"] },
    twitter: { card: "summary_large_image", title: post.title, description: post.excerpt, images: [post.image ? absoluteUrl(post.image) : "/opengraph-image"] },
  };
}

export default async function ArticlePage({ params }: Props) {
  const post = await find(params);
  if (!post) notFound();
  const others = (await listPublishedPosts()).filter((other) => other.id !== post.id);
  // Same category first, then the newest of the rest.
  const related = [...others.filter((other) => other.category === post.category), ...others.filter((other) => other.category !== post.category)].slice(0, 3);
  const url = absoluteUrl(`/blog/${encodeURIComponent(post.slug)}`);
  const jsonLd = graph(organization, {
    "@type": "BlogPosting", headline: post.title, description: post.excerpt, articleSection: post.category, url, mainEntityOfPage: url, inLanguage: "en-IN",
    datePublished: post.publishAt, dateModified: post.updatedAt, wordCount: plainText(post.content).split(/\s+/).filter(Boolean).length,
    image: [absoluteUrl(post.image ?? "/opengraph-image")],
    author: { "@id": ORGANIZATION_ID }, publisher: { "@id": ORGANIZATION_ID },
  }, breadcrumbs([{ name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${encodeURIComponent(post.slug)}` }]));
  return (
    <Container className="py-12 sm:py-16">
      <JsonLd data={jsonLd} />
      <article className="mx-auto max-w-[720px]">
        <nav aria-label="Breadcrumb" className="text-sm"><Link href="/blog" className="font-semibold text-teal">← All articles</Link></nav>
        <p className="mt-6 text-xs font-bold uppercase tracking-[0.14em] text-teal">{post.category}</p>
        <h1 className="mt-3 text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-[2.6rem]">{post.title}</h1>
        <p className="mt-4 text-lg leading-8 text-ink-muted">{post.excerpt}</p>
        <p className="mt-4 text-sm text-ink-muted"><time dateTime={post.publishAt}>{blogDate(post.publishAt)}</time> · {readingMinutes(post.content)} min read</p>
        {/* eslint-disable-next-line @next/next/no-img-element -- pictures come from the blog's own store at unknown sizes */}
        {post.image ? <img src={post.image} alt={post.imageAlt ?? ""} className="mt-8 aspect-[16/9] w-full rounded-3xl object-cover" /> : null}
        <div className="mt-10"><ArticleBody content={post.content} /></div>
        <p className="mt-12 rounded-2xl bg-white p-5 text-xs leading-5 text-ink-muted">This article is general information, not medical, legal or financial advice.</p>
        <ReviewCta />
      </article>
      {related.length ? (
        <section aria-labelledby="related" className="mt-16 border-t border-forest/10 pt-10">
          <h2 id="related" className="text-2xl font-bold tracking-tight text-ink">Related articles</h2>
          <ul className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{related.map((other) => <li key={other.id}><PostCard post={other} /></li>)}</ul>
        </section>
      ) : null}
    </Container>
  );
}
