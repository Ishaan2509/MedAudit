// A plain-text summary of the site for AI assistants (the llms.txt convention), listing the public pages only.
import { listPublishedPosts } from "@/lib/server/api-bundle";
import { GUIDE } from "@/lib/guide";
import { SITE_DESCRIPTION, absoluteUrl } from "@/lib/seo";

export const dynamic = "force-dynamic";

// Some checkers give this file only a few seconds, so a slow database must not hold it back.
const POSTS_TIMEOUT_MS = 2000;

export async function GET() {
  let articles: string[] = [];
  let complete = true;
  try {
    const posts = await Promise.race([
      listPublishedPosts(),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error("Timed out listing articles")), POSTS_TIMEOUT_MS).unref()),
    ]);
    articles = posts.map((post) => `- [${post.title.replace(/[[\]]/g, "")}](${absoluteUrl(`/blog/${encodeURIComponent(post.slug)}`)}): ${post.excerpt}`);
  } catch (error) {
    complete = false;
    console.error(`[llms.txt] ${error instanceof Error ? error.message : String(error)}`);
  }
  const body = [
    "# Daavios",
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    "Daavios checks hospital bills from India line by line against the patient's records. Each line is marked verified, confirmed discrepancy, potential discrepancy or insufficient evidence. Analysts review ambiguous findings. It gives bill review and decision support only, not medical, legal, insurance or financial advice; it does not guarantee savings and does not contact hospitals or insurers without the patient's approval.",
    "",
    "## Pages",
    `- [Home](${absoluteUrl("/")}): what Daavios does, a sample report and frequently asked questions`,
    `- [${GUIDE.title}](${absoluteUrl(GUIDE.path)}): ${GUIDE.description}`,
    `- [About](${absoluteUrl("/about")}): mission, vision and principles behind the reviews`,
    `- [Services](${absoluteUrl("/services")}): what each service includes and its price`,
    `- [FAQs](${absoluteUrl("/faqs")}): answers to common questions`,
    `- [Contact](${absoluteUrl("/contact")}): how to reach Daavios`,
    `- [Careers](${absoluteUrl("/careers")}): openings and internships`,
    `- [Privacy Policy](${absoluteUrl("/privacy")}): how personal and health information is handled`,
    `- [Blog](${absoluteUrl("/blog")}): guides to bills, insurance deductions and patient rights`,
    ...(articles.length ? ["", "## Articles", ...articles] : []),
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": complete ? "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400" : "public, max-age=60" } });
}
