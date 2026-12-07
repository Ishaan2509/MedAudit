import type { MetadataRoute } from "next";
import { SITE_URL } from "@/components/landing/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/about", "/contact", "/privacy", "/terms"].map((path) => ({
    url: `${SITE_URL}${path || "/"}`,
    changeFrequency: "monthly",
    priority: path === "" ? 1 : 0.4,
  }));
}
