import type { MetadataRoute } from "next";
import { listPublishedPosts } from "@/lib/server/api-bundle";
import { absoluteUrl } from "@/lib/seo";
import { GUIDE } from "@/lib/guide";

// Built on request so newly published articles are listed.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "monthly", priority: 1 },
    { url: absoluteUrl(GUIDE.path), lastModified: GUIDE.updated, changeFrequency: "monthly", priority: 0.9 },
    { url: absoluteUrl("/blog"), changeFrequency: "weekly", priority: 0.7 },
    { url: absoluteUrl("/about"), changeFrequency: "monthly", priority: 0.4 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/services"), changeFrequency: "monthly", priority: 0.8 },
    ...["/faqs", "/careers", "/contact", "/partners", "/testimonials"].map((path) => ({ url: absoluteUrl(path), changeFrequency: "monthly" as const, priority: 0.4 })),
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
  ];
  try {
    const posts = await listPublishedPosts();
    return [...pages, ...posts.map((post) => ({
      url: absoluteUrl(`/blog/${encodeURIComponent(post.slug)}`), lastModified: post.updatedAt, changeFrequency: "monthly" as const, priority: 0.6,
      ...(post.image ? { images: [absoluteUrl(post.image)] } : {}),
    }))];
  } catch (error) {
    console.error(`[sitemap] ${error instanceof Error ? error.message : String(error)}`);
    return pages;
  }
}
