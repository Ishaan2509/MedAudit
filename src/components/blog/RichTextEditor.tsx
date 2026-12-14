"use client";
// The article editor: headings, paragraphs, lists, quotes, links, pictures and basic formatting.
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Image from "@tiptap/extension-image";
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Pilcrow, Quote, Redo2, Strikethrough, Underline, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { BLOG_LIMITS, safeLink, type BlogNode } from "@/lib/blog";
import { uploadBlogImage } from "@/lib/remote";

/** Uploads a picture and returns its address, telling the person when it cannot. */
export async function uploadPicture(file: File): Promise<string | undefined> {
  if (file.size > BLOG_LIMITS.imageBytes) { toast.error("Images must be 3 MB or smaller"); return undefined; }
  const reply = await uploadBlogImage(file);
  if (!reply.data) toast.error(reply.message ?? "Could not upload the image");
  return reply.data?.url;
}

function Tool({ label, active, onClick, children }: { label: string; active?: boolean; onClick: () => void; children: React.ReactNode }) {
  return <button type="button" title={label} aria-label={label} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={onClick}
    className={`grid h-9 w-9 place-items-center rounded-lg ${active ? "bg-[#164d40] text-white" : "text-[#52635d] hover:bg-[#edf2f0]"}`}>{children}</button>;
}

function Toolbar({ editor }: { editor: Editor }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [link, setLink] = useState<string | null>(null);
  const run = () => editor.chain().focus();
  const applyLink = () => {
    const href = link?.trim();
    if (!href) run().extendMarkRange("link").unsetLink().run();
    else {
      const full = /^(https?:|mailto:|\/|#)/i.test(href) ? href : `https://${href}`;
      if (!safeLink(full)) return void toast.error("Enter a web address, an email link or a page on this site");
      if (editor.state.selection.empty && !editor.isActive("link")) run().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href: full } }] }).run();
      else run().extendMarkRange("link").setLink({ href: full }).run();
    }
    setLink(null);
  };
  const addImage = async (file: File | undefined) => {
    if (!file) return;
    const url = await uploadPicture(file);
    if (url) run().setImage({ src: url, alt: "" }).run();
  };
  return (
    <div className="border-b border-[#dce7e1]">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-1 p-2">
        <Tool label="Paragraph" active={editor.isActive("paragraph")} onClick={() => run().setParagraph().run()}><Pilcrow size={16} /></Tool>
        <Tool label="Heading" active={editor.isActive("heading", { level: 2 })} onClick={() => run().toggleHeading({ level: 2 }).run()}><Heading2 size={16} /></Tool>
        <Tool label="Subheading" active={editor.isActive("heading", { level: 3 })} onClick={() => run().toggleHeading({ level: 3 }).run()}><Heading3 size={16} /></Tool>
        <Tool label="Bold" active={editor.isActive("bold")} onClick={() => run().toggleBold().run()}><Bold size={16} /></Tool>
        <Tool label="Italic" active={editor.isActive("italic")} onClick={() => run().toggleItalic().run()}><Italic size={16} /></Tool>
        <Tool label="Underline" active={editor.isActive("underline")} onClick={() => run().toggleUnderline().run()}><Underline size={16} /></Tool>
        <Tool label="Strikethrough" active={editor.isActive("strike")} onClick={() => run().toggleStrike().run()}><Strikethrough size={16} /></Tool>
        <Tool label="Bulleted list" active={editor.isActive("bulletList")} onClick={() => run().toggleBulletList().run()}><List size={16} /></Tool>
        <Tool label="Numbered list" active={editor.isActive("orderedList")} onClick={() => run().toggleOrderedList().run()}><ListOrdered size={16} /></Tool>
        <Tool label="Quote" active={editor.isActive("blockquote")} onClick={() => run().toggleBlockquote().run()}><Quote size={16} /></Tool>
        <Tool label="Divider" onClick={() => run().setHorizontalRule().run()}><Minus size={16} /></Tool>
        <Tool label="Link" active={editor.isActive("link")} onClick={() => setLink((editor.getAttributes("link").href as string | undefined) ?? "")}><Link2 size={16} /></Tool>
        <Tool label="Insert image" onClick={() => fileRef.current?.click()}><ImagePlus size={16} /></Tool>
        <Tool label="Undo" onClick={() => run().undo().run()}><Undo2 size={16} /></Tool>
        <Tool label="Redo" onClick={() => run().redo().run()}><Redo2 size={16} /></Tool>
        <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" aria-label="Image file" onChange={(event) => { void addImage(event.target.files?.[0]); event.target.value = ""; }} />
      </div>
      {link !== null ? (
        <div className="flex flex-wrap items-center gap-2 px-3 pb-3">
          <input aria-label="Link address" value={link} onChange={(event) => setLink(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); applyLink(); } }}
            placeholder="https://… (leave empty to remove the link)" className="h-9 min-w-0 flex-1 rounded-lg border border-[#dce7e1] bg-white px-3 text-sm" />
          <button type="button" onClick={applyLink} className="h-9 rounded-lg bg-[#1e7a5f] px-3 text-sm font-semibold text-white">Apply</button>
          <button type="button" onClick={() => setLink(null)} className="h-9 rounded-lg px-3 text-sm text-[#52635d]">Cancel</button>
        </div>
      ) : null}
      {editor.isActive("image") ? (
        <label className="flex flex-wrap items-center gap-2 px-3 pb-3 text-sm text-[#52635d]">Image description
          <input value={(editor.getAttributes("image").alt as string) ?? ""} onChange={(event) => editor.commands.updateAttributes("image", { alt: event.target.value })}
            placeholder="What the picture shows, for screen readers and search" className="h-9 min-w-0 flex-1 rounded-lg border border-[#dce7e1] bg-white px-3 text-sm" />
        </label>
      ) : null}
    </div>
  );
}

export function RichTextEditor({ initial, onChange }: { initial: BlogNode; onChange: (doc: BlogNode) => void }) {
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    extensions: [StarterKit.configure({ heading: { levels: [2, 3] }, code: false, codeBlock: false, link: { openOnClick: false } }), Image],
    content: initial,
    editorProps: { attributes: { class: "article-body article-editor", role: "textbox", "aria-multiline": "true", "aria-label": "Article content" } },
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as BlogNode),
  });
  useEffect(() => () => editor?.destroy(), [editor]);
  return (
    <div className="overflow-hidden rounded-xl border border-[#dce7e1] bg-white">
      {editor ? <><Toolbar editor={editor} /><EditorContent editor={editor} /></> : <p className="p-4 text-sm text-[#718079]" role="status">Loading the editor…</p>}
    </div>
  );
}
