// Blog types and rules shared by the API, the admin editor and the public pages. Framework-free.
// Article content is a structured document (the editor's JSON), never HTML, and only the node types, marks and URLs
// listed here survive, so a post cannot inject markup or scripts into a public page.

export type BlogStatus = "draft" | "scheduled" | "published";
export type BlogMark = { type: "bold" | "italic" | "underline" | "strike" } | { type: "link"; attrs: { href: string } };
export interface BlogNode {
  type: string;
  attrs?: { level?: number; src?: string; alt?: string; start?: number };
  marks?: BlogMark[];
  text?: string;
  content?: BlogNode[];
}
export interface BlogPost {
  id: string;
  slug: string;
  title: string;
  category: string;
  excerpt: string;
  /** Featured image: an uploaded image path or an https address. */
  image?: string;
  imageAlt?: string;
  content: BlogNode;
  status: BlogStatus;
  /** ISO time the post goes (or went) public. Set for scheduled and published posts. */
  publishAt?: string;
  /** Once a post has been public its address stays the same. */
  publishedBefore?: boolean;
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
}
/** A post without its body, for lists and cards. */
export type BlogSummary = Omit<BlogPost, "content"> & { minutes: number };

export const BLOG_CATEGORIES = ["Understanding your bill", "Insurance and claims", "Patient rights", "Financial help", "Industry updates", "Company news", "Daavios updates"];
export const BLOG_LIMITS = { title: 160, category: 60, excerpt: 300, alt: 200, nodes: 4000, text: 100_000, imageBytes: 3 * 1024 * 1024 };
export const EMPTY_DOC: BlogNode = { type: "doc", content: [{ type: "paragraph" }] };

/** Scheduled posts become public by themselves once their time passes: nothing has to run at that moment. */
export const isLive = (post: Pick<BlogPost, "status" | "publishAt">, now = new Date().toISOString()) =>
  post.status !== "draft" && !!post.publishAt && post.publishAt <= now;
export const effectiveStatus = (post: Pick<BlogPost, "status" | "publishAt">, now = new Date().toISOString()): BlogStatus =>
  post.status === "draft" ? "draft" : isLive(post, now) ? "published" : "scheduled";

export const slugify = (title: string) =>
  title.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "") || "post";

export const safeLink = (href: unknown): href is string =>
  typeof href === "string" && href.length <= 2000 && /^(https?:\/\/|mailto:|\/(?![/\\])|#)/i.test(href);
export const safeImage = (src: unknown): src is string =>
  typeof src === "string" && src.length <= 2000 && (/^\/api\/v1\/blog\/images\/[a-z0-9-]+$/i.test(src) || /^https:\/\/[^\s"'<>]+$/i.test(src));

const BLOCKS = new Set(["paragraph", "heading", "bulletList", "orderedList", "listItem", "blockquote", "horizontalRule", "hardBreak", "image"]);

/** Rebuilds a document from untrusted input, keeping only what is allowed. Unknown wrappers are unwrapped, keeping their text. */
export function cleanDoc(input: unknown): BlogNode {
  let nodes = 0;
  let characters = 0;
  const walk = (raw: unknown, depth: number): BlogNode[] => {
    if (!raw || typeof raw !== "object" || depth > 12 || ++nodes > BLOG_LIMITS.nodes) return [];
    const node = raw as Record<string, unknown>;
    const children = () => (Array.isArray(node.content) ? node.content.flatMap((child) => walk(child, depth + 1)) : []);
    if (node.type === "text") {
      if (typeof node.text !== "string" || !node.text) return [];
      const text = node.text.slice(0, BLOG_LIMITS.text - characters);
      characters += text.length;
      const marks: BlogMark[] = [];
      for (const mark of Array.isArray(node.marks) ? node.marks as Array<{ type?: string; attrs?: { href?: unknown } }> : []) {
        if (mark?.type === "bold" || mark?.type === "italic" || mark?.type === "underline" || mark?.type === "strike") marks.push({ type: mark.type });
        else if (mark?.type === "link" && safeLink(mark.attrs?.href)) marks.push({ type: "link", attrs: { href: mark.attrs!.href as string } });
      }
      return text ? [{ type: "text", text, ...(marks.length ? { marks } : {}) }] : [];
    }
    if (typeof node.type !== "string" || !BLOCKS.has(node.type)) return children();
    const attrs = (node.attrs ?? {}) as Record<string, unknown>;
    if (node.type === "image") return safeImage(attrs.src) ? [{ type: "image", attrs: { src: attrs.src, alt: typeof attrs.alt === "string" ? attrs.alt.slice(0, BLOG_LIMITS.alt) : "" } }] : [];
    if (node.type === "horizontalRule" || node.type === "hardBreak") return [{ type: node.type }];
    const content = children();
    const extra = node.type === "heading" ? { attrs: { level: attrs.level === 3 ? 3 : 2 } } : node.type === "orderedList" && Number.isInteger(attrs.start) && (attrs.start as number) > 1 ? { attrs: { start: attrs.start as number } } : {};
    return [{ type: node.type, ...extra, ...(content.length ? { content } : {}) }];
  };
  const content = input && typeof input === "object" && Array.isArray((input as BlogNode).content) ? (input as BlogNode).content!.flatMap((child) => walk(child, 1)) : [];
  return { type: "doc", content };
}

export const plainText = (node: BlogNode): string => node.text ?? (node.content ?? []).map(plainText).join(node.type === "paragraph" || node.type === "heading" ? "" : " ");
export const hasBody = (doc: BlogNode): boolean => plainText(doc).trim().length > 0 || JSON.stringify(doc).includes('"type":"image"');
export const readingMinutes = (doc: BlogNode) => Math.max(1, Math.round(plainText(doc).split(/\s+/).filter(Boolean).length / 200));
export const summarise = ({ content, ...post }: BlogPost): BlogSummary => ({ ...post, minutes: readingMinutes(content) });
export const blogDate = (iso: string | undefined) => (iso ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(iso)) : "");
