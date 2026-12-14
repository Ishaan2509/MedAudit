import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/landing/site";

// The signed-in app is private. Blog pictures live under /api/ and must stay fetchable for image search and link previews.
const allow = ["/", "/api/v1/blog/images/"];
const disallow = ["/admin", "/api/", "/dashboard", "/cases", "/documents", "/reports", "/notifications", "/settings", "/new-audit", "/welcome"];
/**
 * AI search and assistant crawlers, named so the choice is visible. A crawler with its own group ignores the "*" group,
 * so each gets the same private paths. To keep the site out of AI model training, move GPTBot, ClaudeBot,
 * Google-Extended, Applebot-Extended and CCBot into a rule with `disallow: "/"`.
 */
const AI_CRAWLERS = ["OAI-SearchBot", "ChatGPT-User", "GPTBot", "Claude-SearchBot", "Claude-User", "ClaudeBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "CCBot"];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow, disallow }, { userAgent: AI_CRAWLERS, allow, disallow }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
