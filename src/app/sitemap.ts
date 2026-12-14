import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/landing/site";
import { listPublishedPosts } from "@/lib/server/api-bundle";

// Built on request so newly published articles are listed.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages: MetadataRoute.Sitemap = ["", "/about", "/contact", "/privacy", "/terms", "/blog"].map((path) => ({
    url: `${SITE_URL}${path || "/"}`,
    changeFrequency: path === "/blog" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "/blog" ? 0.7 : 0.4,
  }));
  try {
    const posts = await listPublishedPosts();
    return [...pages, ...posts.map((post) => ({ url: `${SITE_URL}/blog/${encodeURIComponent(post.slug)}`, lastModified: post.updatedAt, changeFrequency: "monthly" as const, priority: 0.6 }))];
  } catch (error) {
    console.error(`[sitemap] ${error instanceof Error ? error.message : String(error)}`);
    return pages;
  }
}
