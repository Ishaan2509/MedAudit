"use client";
// Blog management: every post with its status and dates.
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { blogDate, effectiveStatus, type BlogSummary } from "@/lib/blog";
import { API_MODE, deleteBlogPost, getBlogPost, listBlogPosts, saveBlogPost } from "@/lib/remote";
import { StatusChip } from "@/components/blog/StatusChip";

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const action = "text-sm font-semibold text-[#1e7a5f]";

export default function BlogManagement() {
  const [posts, setPosts] = useState<BlogSummary[] | null>(API_MODE ? null : []);
  const [error, setError] = useState<string>();
  const [filter, setFilter] = useState("all");
  const load = () => listBlogPosts().then((reply) => { if (reply.data) { setPosts(reply.data.posts); setError(undefined); } else setError(reply.message ?? "Could not load the posts"); });
  // Refreshed every minute so a scheduled post shows as published when its time passes.
  useEffect(() => {
    if (!API_MODE) return;
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const remove = async (post: BlogSummary) => {
    if (!window.confirm(`Delete “${post.title}”? This cannot be undone.`)) return;
    const reply = await deleteBlogPost(post.id);
    if (reply.data) toast.success("Post deleted"); else toast.error(reply.message ?? "Could not delete the post");
    void load();
  };
  const cancelSchedule = async (post: BlogSummary) => {
    const full = await getBlogPost(post.id);
    if (!full.data) return void toast.error(full.message ?? "Could not load the post");
    const reply = await saveBlogPost({ ...full.data.post, action: "draft" }, post.id);
    if (reply.data) toast.success("Schedule cancelled. Saved as a draft"); else toast.error(reply.message ?? "Could not cancel the schedule");
    void load();
  };

  const shown = (posts ?? []).filter((post) => filter === "all" || effectiveStatus(post) === filter);
  return (
    <div className="mx-auto max-w-[1200px]">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="text-sm text-[#718079]">Public website</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Blog management</h1></div>
        <div className="flex gap-2">
          <a href="/blog" target="_blank" rel="noopener" className="rounded-xl border border-[#dce7e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#164d40]">View blog</a>
          <Link href="/admin/blog/new" className="rounded-xl bg-[#1e7a5f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#164d40]">New post</Link>
        </div>
      </header>
      {!API_MODE ? <p className="surface mt-6 p-5 text-sm">The blog needs the real backend. It is not available in the browser-only demo.</p> : null}
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Filter by status">
        {["all", "draft", "scheduled", "published"].map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className={`rounded-full px-3 py-1.5 text-sm capitalize ${filter === value ? "bg-[#164d40] text-white" : "border border-[#dce7e1] bg-white text-[#52635d]"}`}>{value}</button>)}
      </div>
      <div className="surface mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[#718079]"><tr>{["Title", "Status", "Publication date", "Last edited", "Actions"].map((heading) => <th key={heading} scope="col" className="px-3 py-3 font-semibold">{heading}</th>)}</tr></thead>
          <tbody>
            {shown.map((post) => {
              const status = effectiveStatus(post);
              return (
                <tr key={post.id} className="border-t border-[#e8efeb]">
                  <td className="max-w-[260px] px-3 py-3"><Link href={`/admin/blog/${post.id}`} className="font-semibold text-[#164d40]">{post.title}</Link><span className="block text-xs text-[#718079]">{post.category || "No category"}</span></td>
                  <td className="px-3 py-3"><StatusChip status={status} /></td>
                  <td className="px-3 py-3">{status === "draft" || !post.publishAt ? "—" : status === "scheduled" ? when(post.publishAt) : blogDate(post.publishAt)}</td>
                  <td className="px-3 py-3">{when(post.updatedAt)}<span className="block text-xs text-[#718079]">{post.updatedBy}</span></td>
                  <td className="px-3 py-3"><div className="flex flex-wrap gap-x-3 gap-y-1">
                    <Link href={`/admin/blog/${post.id}`} className={action}>Edit</Link>
                    <Link href={`/admin/blog/${post.id}?preview=1`} className={action}>Preview</Link>
                    {status === "published" ? <a href={`/blog/${post.slug}`} target="_blank" rel="noopener" className={action}>View</a> : null}
                    {status === "scheduled" ? <button type="button" className={action} onClick={() => void cancelSchedule(post)}>Cancel schedule</button> : null}
                    <button type="button" className="text-sm font-semibold text-[#9c4a3b]" onClick={() => void remove(post)}>Delete</button>
                  </div></td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {posts === null && !error ? <p role="status" className="p-5 text-sm text-[#718079]">Loading posts…</p> : null}
        {posts !== null && !shown.length ? <p className="p-5 text-sm text-[#718079]">{posts.length ? "No posts with this status." : "No posts yet. Write the first one with “New post”."}</p> : null}
      </div>
    </div>
  );
}
