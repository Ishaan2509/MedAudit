import { PostEditor } from "@/components/blog/PostEditor";

export default async function EditPostPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ preview?: string }> }) {
  const [{ id }, { preview }] = await Promise.all([params, searchParams]);
  return <PostEditor key={id} id={id} startInPreview={preview === "1"} />;
}
