"use client";
// Add, edit, reorder, publish and delete the entries of one list.
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FieldsForm } from "@/components/site-admin/FieldsForm";
import { useUnsaved } from "@/components/site-admin/useUnsaved";
import { Header, Needs, action, danger, primary, secondary, when } from "@/components/site-admin/ui";
import { collectionDef, type CmsItem, type CollectionDef } from "@/lib/cms/collections";
import { pageDef } from "@/lib/cms/pages";
import { defaultsOf, type Content } from "@/lib/cms/schema";
import { deleteAdminItem, listAdminItems, moveAdminItem, saveAdminItem } from "@/lib/cms-client";

const PAGE_OF: Record<string, string> = { services: "/services", team: "/about#team", milestones: "/about#journey", achievements: "/about#achievements", partners: "/partners", testimonials: "/testimonials", faqs: "/faqs", jobs: "/careers" };

export default function ListScreen() {
  const def = collectionDef(String(useParams().list));
  if (!def) return <p className="surface p-5 text-sm">There is no such section. <Link href="/admin/site" className={action}>Back to the overview</Link></p>;
  return <Needs permission={def.permission}><List key={def.key} def={def} /></Needs>;
}

function List({ def }: { def: CollectionDef }) {
  const [items, setItems] = useState<CmsItem[]>();
  const [editing, setEditing] = useState<CmsItem | "new">();
  const [error, setError] = useState<string>();
  const load = () => listAdminItems(def.key).then((reply) => { if (reply.data) { setItems(reply.data.items); setError(undefined); } else setError(reply.message ?? "Could not load the list"); });
  useEffect(() => { void load(); }, [def.key]); // eslint-disable-line react-hooks/exhaustive-deps

  if (editing) return <Entry def={def} item={editing === "new" ? undefined : editing} done={() => { setEditing(undefined); void load(); }} />;

  const move = async (item: CmsItem, direction: "up" | "down") => {
    const reply = await moveAdminItem(def.key, item.id, direction);
    if (reply.status !== 200) toast.error(reply.message ?? "Could not move it");
    await load();
  };
  const remove = async (item: CmsItem) => {
    if (!window.confirm(`Delete “${item.data[def.titleField]}”? This cannot be undone.`)) return;
    const reply = await deleteAdminItem(def.key, item.id);
    if (reply.data) toast.success("Deleted"); else toast.error(reply.message ?? "Could not delete");
    await load();
  };

  return (
    <div className="mx-auto max-w-[1000px]">
      <Link href="/admin/site" className={action}>← Website management</Link>
      <Header title={def.title} note="Only published entries appear on the website, in this order.">
        {PAGE_OF[def.key] ? <a href={PAGE_OF[def.key]} target="_blank" rel="noopener" className={secondary}>View page</a> : null}
        {def.key === "jobs" ? <Link href={`/admin/site/pages/careersPage`} className={secondary}>{pageDef("careersPage")!.title} text</Link> : null}
        <button type="button" className={primary} onClick={() => setEditing("new")}>Add {def.singular}</button>
      </Header>
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      <div className="surface mt-6 overflow-x-auto">
        <table className="w-full min-w-[520px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[#718079]"><tr>{["Entry", "Status", "Last edited", "Actions"].map((heading) => <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead>
          <tbody>
            {items?.map((item, index) => (
              <tr key={item.id} className="border-t border-[#e8efeb]">
                <td className="max-w-[320px] px-4 py-3"><button type="button" className="text-left font-semibold text-[#164d40]" onClick={() => setEditing(item)}>{item.data[def.titleField]}</button></td>
                <td className="px-4 py-3">{item.published ? "Published" : "Draft (hidden)"}</td>
                <td className="px-4 py-3">{when(item.updatedAt)}<span className="block text-xs text-[#718079]">{item.updatedBy}</span></td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <button type="button" className={action} onClick={() => setEditing(item)}>Edit</button>
                    <button type="button" className={action} disabled={index === 0} onClick={() => void move(item, "up")}>Up</button>
                    <button type="button" className={action} disabled={index === items.length - 1} onClick={() => void move(item, "down")}>Down</button>
                    <button type="button" className={danger} onClick={() => void remove(item)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!items && !error ? <p role="status" className="p-5 text-sm text-[#718079]">Loading…</p> : null}
        {items && !items.length ? <p className="p-5 text-sm text-[#718079]">Nothing here yet. Add the first {def.singular}.</p> : null}
      </div>
    </div>
  );
}

function Entry({ def, item, done }: { def: CollectionDef; item?: CmsItem; done: () => void }) {
  const [data, setData] = useState<Content>(() => ({ ...defaultsOf(def.fields), ...item?.data }));
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  useUnsaved(dirty);
  const save = async (published: boolean) => {
    setBusy(true);
    const reply = await saveAdminItem(def.key, { data, published, seen: item?.updatedAt }, item?.id);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not save");
    toast.success(published ? "Saved. The website shows it now" : "Saved as a hidden draft");
    done();
  };
  return (
    <div className="mx-auto max-w-[800px]">
      <button type="button" className={action} onClick={() => { if (!dirty || window.confirm("Discard your unsaved changes?")) done(); }}>← {def.title}</button>
      <Header title={item ? `Edit ${def.singular}` : `New ${def.singular}`} />
      <form className="surface mt-6 p-5" onSubmit={(event) => { event.preventDefault(); void save(true); }}>
        <FieldsForm fields={def.fields} value={data} onChange={(next) => { setData(next); setDirty(true); }} />
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="submit" className={primary} disabled={busy}>{item?.published ? "Save changes" : "Publish"}</button>
          <button type="button" className={secondary} disabled={busy} onClick={() => void save(false)}>{item?.published ? "Unpublish to draft" : "Save as draft"}</button>
        </div>
      </form>
    </div>
  );
}
