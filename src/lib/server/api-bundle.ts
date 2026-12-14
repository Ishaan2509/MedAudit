// Server-only: the public blog pages read posts straight from the API bundle running in this process (the same file
// the /api/v1 route loads), so rendering needs no HTTP request to ourselves. Only published posts are exposed.
import { createRequire } from "node:module";
import path from "node:path";
import { cache } from "react";
import type { BlogPost, BlogSummary } from "@/lib/blog";

interface PublicBlog { list(): Promise<BlogSummary[]>; get(slug: string): Promise<BlogPost | undefined> }

function publicBlog(): PublicBlog {
  const requireAtRuntime = createRequire(path.join(process.cwd(), "package.json"));
  return (requireAtRuntime(path.join(process.cwd(), "api", "_bundle.cjs")) as { publicBlog: PublicBlog }).publicBlog;
}

export const listPublishedPosts = cache(async () => publicBlog().list());
export const getPublishedPost = cache(async (slug: string) => publicBlog().get(slug));
