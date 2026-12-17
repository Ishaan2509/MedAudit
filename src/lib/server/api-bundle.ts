// Server-only: the public blog pages read posts straight from the API bundle running in this process (the same file
// the /api/v1 route loads), so rendering needs no HTTP request to ourselves. Only published posts are exposed.
import { createRequire } from "node:module";
import path from "node:path";
import { cache } from "react";
import type { BlogPost, BlogSummary } from "@/lib/blog";
import { collectionDef, type CmsItem, type CollectionKey } from "@/lib/cms/collections";
import { pageContent, type PageKey } from "@/lib/cms/pages";
import { defaultsOf, type Content } from "@/lib/cms/schema";

interface PublicBlog { list(): Promise<BlogSummary[]>; get(slug: string): Promise<BlogPost | undefined> }

interface PublicSite { page(key: PageKey): Promise<Content>; list(key: CollectionKey): Promise<CmsItem[]> }

function bundle() {
  const requireAtRuntime = createRequire(path.join(process.cwd(), "package.json"));
  return requireAtRuntime(path.join(process.cwd(), "api", "_bundle.cjs")) as { publicBlog: PublicBlog; publicSite: PublicSite };
}
const publicBlog = () => bundle().publicBlog;

export const listPublishedPosts = cache(async () => publicBlog().list());
export const getPublishedPost = cache(async (slug: string) => publicBlog().get(slug));

// A website page must still open when the database is down or slow, so it falls back to the built-in text.
const TIMEOUT_MS = 6000;
async function within<T>(label: string, work: () => Promise<T>, fallback: () => T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([work(), new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("Timed out")), TIMEOUT_MS); })]);
  } catch (error) {
    console.error(`[${label}] ${error instanceof Error ? error.message : String(error)}`);
    return fallback();
  } finally { clearTimeout(timer); }
}

export const getPageContent = cache(async (key: PageKey): Promise<Content> => within(`page ${key}`, () => bundle().publicSite.page(key), () => pageContent(key)));
/** Published entries of a list, as their field values plus `id`. */
export const listEntries = cache(async (key: CollectionKey): Promise<Content[]> => within(
  `list ${key}`,
  async () => (await bundle().publicSite.list(key)).map((item) => ({ ...item.data, id: item.id })),
  () => (collectionDef(key)?.defaults ?? []).map((entry, index) => ({ ...defaultsOf(collectionDef(key)!.fields), ...entry, id: `${key}-default-${index + 1}` })),
));
