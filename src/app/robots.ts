import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/landing/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/dashboard", "/cases", "/documents", "/reports", "/notifications", "/settings", "/new-audit"] },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
