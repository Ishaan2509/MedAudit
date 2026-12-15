import Link from "next/link";
import { blogDate, type BlogSummary } from "@/lib/blog";

/** Shown when a post has no featured image. */
export function ImageFallback({ className = "" }: { className?: string }) {
  return <div aria-hidden="true" className={`grid place-items-center bg-sage-soft font-display text-4xl font-extrabold text-forest/40 ${className}`}>D</div>;
}

export function PostCard({ post }: { post: BlogSummary }) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-forest/10 bg-white transition-shadow hover:shadow-[0_18px_40px_rgba(22,78,64,0.12)]">
      {/* eslint-disable-next-line @next/next/no-img-element -- pictures come from the blog's own store at unknown sizes */}
      {post.image ? <img src={post.image} alt={post.imageAlt ?? ""} loading="lazy" className="aspect-[16/9] w-full object-cover" /> : <ImageFallback className="aspect-[16/9] w-full" />}
      <div className="flex flex-1 flex-col p-5">
        <p className="text-xs font-bold uppercase tracking-[0.12em] text-teal">{post.category}</p>
        <h2 className="mt-2 text-lg font-bold leading-snug text-ink">
          {/* The whole card is clickable. */}
          <Link href={`/blog/${encodeURIComponent(post.slug)}`} className="after:absolute after:inset-0 group-hover:text-forest">{post.title}</Link>
        </h2>
        <p className="mt-2 line-clamp-3 text-sm leading-6 text-ink-muted">{post.excerpt}</p>
        <p className="mt-auto pt-4 text-xs text-ink-muted"><time dateTime={post.publishAt}>{blogDate(post.publishAt)}</time> · {post.minutes} min read</p>
      </div>
    </article>
  );
}
