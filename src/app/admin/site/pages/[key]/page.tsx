"use client";
// Edit the text, pictures and video of one page.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FieldsForm } from "@/components/site-admin/FieldsForm";
import { useUnsaved } from "@/components/site-admin/useUnsaved";
import { Header, Needs, action, primary, secondary, when } from "@/components/site-admin/ui";
import { pageDef, type PageDef } from "@/lib/cms/pages";
import type { Content } from "@/lib/cms/schema";
import { getAdminPage, resetAdminPage, saveAdminPage, type AdminPage } from "@/lib/cms-client";

export default function PageEditorScreen() {
  const def = pageDef(String(useParams().key));
  if (!def) return <p className="surface p-5 text-sm">There is no such page. <Link href="/admin/site" className={action}>Back to the overview</Link></p>;
  return <Needs permission="content"><Editor key={def.key} def={def} /></Needs>;
}

function Editor({ def }: { def: PageDef }) {
  const [page, setPage] = useState<AdminPage>();
  const [data, setData] = useState<Content>({});
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useUnsaved(dirty);
  const adopt = (next: AdminPage) => { setPage(next); setData(next.data); setDirty(false); };
  useEffect(() => {
    void getAdminPage(def.key).then((reply) => (reply.data ? adopt(reply.data.page) : setError(reply.message ?? "Could not load the page")));
  }, [def.key]);

  const save = async () => {
    setBusy(true);
    const reply = await saveAdminPage(def.key, data, page?.updatedAt);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not save");
    adopt({ ...reply.data.page });
    toast.success("Saved. The website shows it now");
  };
  const reset = async () => {
    if (!window.confirm("Replace this page with the original built-in text? Your edits to it will be lost.")) return;
    setBusy(true);
    const reply = await resetAdminPage(def.key);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not reset");
    adopt(reply.data.page);
    toast.success("Back to the original text");
  };

  return (
    <div className="mx-auto max-w-[900px]">
      <Link href="/admin/site" className={action}>← Website management</Link>
      <Header title={def.title} note={page?.updatedAt ? `Last saved ${when(page.updatedAt)} by ${page.updatedBy}` : "Showing the original text; nothing has been changed yet."}>
        <a href={def.path} target="_blank" rel="noopener" className={secondary}>View page</a>
      </Header>
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      {!page && !error ? <p role="status" className="mt-6 text-sm text-[#718079]">Loading…</p> : null}
      {page ? (
        <form className="mt-6" onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <FieldsForm fields={def.fields} value={data} onChange={(next) => { setData(next); setDirty(true); }} />
          <div className="sticky bottom-0 mt-6 flex flex-wrap items-center gap-3 border-t border-[#dce7e1] bg-[#fffbf7] py-4">
            <button type="submit" className={primary} disabled={busy || !dirty}>{busy ? "Saving…" : "Save and publish"}</button>
            {dirty ? <span className="text-sm text-[#8a6422]">Unsaved changes</span> : null}
            <button type="button" className={`${secondary} ml-auto`} disabled={busy || !page.updatedAt} onClick={() => void reset()}>Restore original text</button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
