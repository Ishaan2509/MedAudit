"use client";
// Create or edit one post: details, article, preview, and draft / publish now / schedule.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { BLOG_CATEGORIES, BLOG_LIMITS, EMPTY_DOC, blogDate, effectiveStatus, type BlogNode, type BlogPost } from "@/lib/blog";
import { API_MODE, deleteBlogPost, getBlogPost, saveBlogPost, type BlogDraft } from "@/lib/remote";
import { ArticleBody } from "./ArticleBody";
import { RichTextEditor, uploadPicture } from "./RichTextEditor";
import { StatusChip } from "./StatusChip";

const field = "mt-1 w-full rounded-xl border border-[#dce7e1] bg-white px-3 py-2.5 text-sm font-normal";
const primary = "rounded-xl bg-[#1e7a5f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60";
const secondary = "rounded-xl border border-[#dce7e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#164d40] disabled:opacity-60";
const toLocalInput = (iso: string) => { const date = new Date(iso); return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16); };
type Fields = { title: string; category: string; excerpt: string; image: string; imageAlt: string; content: BlogNode };
const fieldsOf = (post?: BlogPost): Fields => ({ title: post?.title ?? "", category: post?.category ?? "", excerpt: post?.excerpt ?? "", image: post?.image ?? "", imageAlt: post?.imageAlt ?? "", content: post?.content ?? EMPTY_DOC });

export function PostEditor({ id, startInPreview = false }: { id?: string; startInPreview?: boolean }) {
  const [loaded, setLoaded] = useState<{ post?: BlogPost } | null>(id ? null : {});
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (!id || !API_MODE) return;
    void getBlogPost(id).then((reply) => (reply.data ? setLoaded({ post: reply.data.post }) : setError(reply.message ?? "Could not load the post")));
  }, [id]);
  if (error) return <p role="alert" className="surface p-5 text-sm">{error}. <Link href="/admin/blog" className="font-semibold text-[#1e7a5f]">Back to all posts</Link></p>;
  if (!loaded) return <p role="status" className="text-sm text-[#718079]">Loading the post…</p>;
  return <Form initial={loaded.post} startInPreview={startInPreview} />;
}

function Form({ initial, startInPreview }: { initial?: BlogPost; startInPreview: boolean }) {
  const router = useRouter();
  const [post, setPost] = useState(initial);
  const [form, setForm] = useState<Fields>(() => fieldsOf(initial));
  const [preview, setPreview] = useState(startInPreview);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [when, setWhen] = useState(() => (initial?.status === "scheduled" && initial.publishAt ? toLocalInput(initial.publishAt) : ""));
  const status = post ? effectiveStatus(post) : "draft";
  const set = (patch: Partial<Fields>) => { setForm((current) => ({ ...current, ...patch })); setDirty(true); };

  // Warn before leaving with unsaved work.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (action: BlogDraft["action"], done: string) => {
    if (action === "schedule" && !when) return void toast.error("Choose the date and time to publish");
    setBusy(true);
    const reply = await saveBlogPost({ ...form, action, ...(action === "schedule" ? { publishAt: new Date(when).toISOString() } : {}) }, post?.id);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not save the post");
    toast.success(done);
    setDirty(false);
    setPost(reply.data.post);
    if (!post) router.replace(`/admin/blog/${reply.data.post.id}`);
  };
  const remove = async () => {
    if (!post || !window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    setBusy(true);
    const reply = await deleteBlogPost(post.id);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not delete the post");
    toast.success("Post deleted");
    router.push("/admin/blog");
  };
  const featured = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const url = await uploadPicture(file);
    setBusy(false);
    if (url) set({ image: url });
  };

  return (
    <div className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin/blog" className="text-sm font-semibold text-[#1e7a5f]">← All posts</Link>
          <h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">{post ? "Edit post" : "New post"}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#718079]">
            <StatusChip status={status} />
            {post?.publishAt && status !== "draft" ? <span>{status === "scheduled" ? "Goes live" : "Published"} {new Date(post.publishAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span> : null}
            {dirty ? <span className="text-[#8a6422]">Unsaved changes</span> : null}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={secondary} aria-pressed={preview} onClick={() => setPreview((value) => !value)}>{preview ? "Back to editing" : "Preview"}</button>
          {status === "published" && post ? <a href={`/blog/${post.slug}`} target="_blank" rel="noopener" className={secondary}>View live</a> : null}
        </div>
      </header>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0">
          {preview ? (
            <article className="surface p-6 sm:p-10">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#1e7a5f]">{form.category || "No category"} · {blogDate(post?.publishAt) || "Not published yet"}</p>
              <h2 className="mt-2 font-serif text-3xl font-semibold text-[#164d40]">{form.title || "Untitled"}</h2>
              <p className="mt-3 text-[#56635e]">{form.excerpt}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {form.image ? <img src={form.image} alt={form.imageAlt} className="mt-6 aspect-[16/9] w-full rounded-2xl object-cover" /> : null}
              <div className="mt-8"><ArticleBody content={form.content} /></div>
            </article>
          ) : null}
          {/* Kept mounted while previewing so the editor keeps its undo history. */}
          <div className="space-y-4" hidden={preview}>
            <label className="block text-sm font-semibold">Title<input className={`${field} !text-lg`} maxLength={BLOG_LIMITS.title} value={form.title} onChange={(event) => set({ title: event.target.value })} /></label>
            <label className="block text-sm font-semibold">Excerpt
              <textarea className={field} rows={3} maxLength={BLOG_LIMITS.excerpt} value={form.excerpt} onChange={(event) => set({ excerpt: event.target.value })} placeholder="One or two sentences shown on the blog page and in search results" />
              <span className="mt-1 block text-right text-xs font-normal text-[#718079]">{form.excerpt.length}/{BLOG_LIMITS.excerpt}</span>
            </label>
            <div>
              <p className="mb-1 text-sm font-semibold">Article</p>
              <RichTextEditor initial={form.content} onChange={(content) => set({ content })} />
            </div>
          </div>
        </div>

        <aside className="space-y-4">
          <section className="surface space-y-3 p-4" aria-label="Publishing">
            <h2 className="font-semibold">Publishing</h2>
            {status === "published" ? (
              <>
                <button type="button" className={`${primary} w-full`} disabled={busy} onClick={() => void save("publish", "Changes are live")}>Update live post</button>
                <button type="button" className={`${secondary} w-full`} disabled={busy} onClick={() => { if (window.confirm("Take this post off the public website and keep it as a draft?")) void save("draft", "Post unpublished and saved as a draft"); }}>Unpublish to draft</button>
              </>
            ) : (
              <>
                <button type="button" className={`${primary} w-full`} disabled={busy} onClick={() => void save("publish", "Published")}>Publish now</button>
                <button type="button" className={`${secondary} w-full`} disabled={busy} onClick={() => void save("draft", status === "scheduled" ? "Schedule cancelled. Saved as a draft" : "Draft saved")}>{status === "scheduled" ? "Cancel schedule" : "Save as draft"}</button>
                <div className="border-t border-[#e8efeb] pt-3">
                  <label className="block text-sm font-semibold">Publish on<input type="datetime-local" className={field} value={when} min={toLocalInput(new Date().toISOString())} onChange={(event) => setWhen(event.target.value)} /></label>
                  <p className="mt-1 text-xs text-[#718079]">Your device’s time zone. It goes live by itself.</p>
                  <button type="button" className={`${secondary} mt-2 w-full`} disabled={busy} onClick={() => void save("schedule", "Post scheduled")}>{status === "scheduled" ? "Save new time and changes" : "Schedule"}</button>
                </div>
              </>
            )}
          </section>
          <section className="surface space-y-3 p-4" aria-label="Details">
            <label className="block text-sm font-semibold">Category<input className={field} list="blog-categories" maxLength={BLOG_LIMITS.category} value={form.category} onChange={(event) => set({ category: event.target.value })} placeholder="Pick or type one" /></label>
            <datalist id="blog-categories">{BLOG_CATEGORIES.map((category) => <option key={category} value={category} />)}</datalist>
            <div className="text-sm font-semibold">Featured image
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {form.image ? <img src={form.image} alt="" className="mt-2 aspect-[16/9] w-full rounded-xl object-cover" /> : null}
              <input type="file" aria-label="Upload featured image" accept="image/png,image/jpeg,image/gif,image/webp" className="mt-2 block w-full text-xs font-normal" onChange={(event) => { void featured(event.target.files?.[0]); event.target.value = ""; }} />
              <p className="mt-1 text-xs font-normal text-[#718079]">PNG, JPEG, GIF or WebP, up to 3 MB. Wide pictures (16:9) look best.</p>
              {form.image ? <button type="button" className="mt-1 text-xs font-semibold text-[#9c4a3b]" onClick={() => set({ image: "", imageAlt: "" })}>Remove image</button> : null}
            </div>
            {form.image ? <label className="block text-sm font-semibold">Image description<input className={field} maxLength={BLOG_LIMITS.alt} value={form.imageAlt} onChange={(event) => set({ imageAlt: event.target.value })} /></label> : null}
          </section>
          {post ? <button type="button" className="w-full rounded-xl border border-[#f0c6bd] bg-white px-4 py-2.5 text-sm font-semibold text-[#9c4a3b]" disabled={busy} onClick={() => void remove()}>Delete post</button> : null}
        </aside>
      </div>
    </div>
  );
}
