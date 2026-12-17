"use client";
// Every uploaded picture, shared by the website pages and the blog.
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { uploadPicture } from "@/components/blog/RichTextEditor";
import { Header, Needs, action, danger, when } from "@/components/site-admin/ui";
import { deleteMedia, listMedia, type MediaImage } from "@/lib/cms-client";

export default function MediaScreen() {
  return <Needs permission="media"><Library /></Needs>;
}

function Library() {
  const [images, setImages] = useState<MediaImage[]>();
  const [error, setError] = useState<string>();
  const load = () => listMedia().then((reply) => { if (reply.data) { setImages(reply.data.images); setError(undefined); } else setError(reply.message ?? "Could not load"); });
  useEffect(() => { void load(); }, []);
  const upload = async (file: File | undefined) => {
    if (file && (await uploadPicture(file))) { toast.success("Uploaded"); await load(); }
  };
  const remove = async (image: MediaImage) => {
    if (!window.confirm("Delete this picture? This cannot be undone.")) return;
    const reply = await deleteMedia(image.id);
    if (reply.data) toast.success("Deleted"); else toast.error(reply.message ?? "Could not delete");
    await load();
  };
  return (
    <div className="mx-auto max-w-[1100px]">
      <Link href="/admin/site" className={action}>← Website management</Link>
      <Header title="Media library" note="PNG, JPEG, GIF or WebP up to 3 MB. Videos are added by address (YouTube, Vimeo or an MP4) on the page that shows them.">
        <label className="text-sm font-semibold">Upload a picture<input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="mt-1 block text-xs font-normal" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} /></label>
      </Header>
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      {images && !images.length ? <p className="surface mt-6 p-5 text-sm text-[#718079]">No pictures uploaded yet.</p> : null}
      <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {images?.map((image) => (
          <li key={image.id} className="surface p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={image.url} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-xl object-contain" />
            <p className="mt-2 text-xs text-[#718079]">{when(image.createdAt)}</p>
            <div className="mt-2 flex justify-between">
              <button type="button" className={action} onClick={() => void navigator.clipboard.writeText(image.url).then(() => toast.success("Address copied"), () => toast.error("Could not copy"))}>Copy address</button>
              <button type="button" className={danger} onClick={() => void remove(image)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
