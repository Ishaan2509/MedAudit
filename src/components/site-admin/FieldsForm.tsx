"use client";
// Draws a form from a list of field definitions, so every page and list is edited the same way.
import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { uploadPicture } from "@/components/blog/RichTextEditor";
import { defaultsOf, type Content, type Field } from "@/lib/cms/schema";
import { action, danger, field as box, secondary } from "./ui";

export function FieldsForm({ fields, value, onChange }: { fields: Field[]; value: Content; onChange: (next: Content) => void }) {
  return (
    <div className="space-y-4">
      {fields.map((item) => (
        <div key={item.name}>
          {item.section ? <h2 className="mb-3 mt-8 border-t border-[#dce7e1] pt-5 font-serif text-xl font-semibold text-[#164d40]">{item.section}</h2> : null}
          <Control def={item} value={value[item.name]} onChange={(next) => onChange({ ...value, [item.name]: next })} />
        </div>
      ))}
    </div>
  );
}

function Control({ def, value, onChange }: { def: Field; value: unknown; onChange: (next: unknown) => void }) {
  const caption = <>{def.label}{def.required ? <span className="text-[#9c4a3b]"> *</span> : null}</>;
  const help = def.help ? <span className="mt-1 block text-xs font-normal text-[#718079]">{def.help}</span> : null;
  const text = (value as string) ?? "";

  if (def.type === "group") return <Group def={def} value={(value as Content[]) ?? []} onChange={onChange} />;
  if (def.type === "image") return <Picture caption={caption} value={text} onChange={onChange} />;
  if (def.type === "boolean") {
    return <label className="flex items-start gap-3 text-sm font-semibold"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={value === true} onChange={(event) => onChange(event.target.checked)} /><span>{caption}{help}</span></label>;
  }
  if (def.type === "textarea" || def.type === "lines") {
    const lines = def.type === "lines";
    const shown = lines ? ((value as string[]) ?? []).join("\n") : text;
    return (
      <label className="block text-sm font-semibold">{caption}
        <textarea className={box} rows={lines ? Math.min(10, Math.max(3, shown.split("\n").length + 1)) : 4} maxLength={lines ? undefined : def.max ?? 6000} value={shown}
          onChange={(event) => onChange(lines ? event.target.value.split("\n") : event.target.value)} />
        {help}
      </label>
    );
  }
  if (def.type === "select") {
    return (
      <label className="block text-sm font-semibold">{caption}
        <select className={box} value={text} onChange={(event) => onChange(event.target.value)}>
          <option value="">Choose…</option>
          {def.options?.map((option) => <option key={option}>{option}</option>)}
        </select>
        {help}
      </label>
    );
  }
  return (
    <label className="block text-sm font-semibold">{caption}
      <input className={box} type={def.type === "date" ? "date" : def.type === "email" ? "email" : "text"} maxLength={def.type === "date" ? undefined : def.max ?? (def.type === "text" ? 200 : 2000)} value={text} onChange={(event) => onChange(event.target.value)} />
      {help}
    </label>
  );
}

function Picture({ caption, value, onChange }: { caption: React.ReactNode; value: string; onChange: (next: string) => void }) {
  const [busy, setBusy] = useState(false);
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    const url = await uploadPicture(file);
    setBusy(false);
    if (url) onChange(url);
  };
  return (
    <fieldset className="text-sm font-semibold">
      <legend>{caption}</legend>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {value ? <img src={value} alt="" className="mt-2 max-h-40 rounded-xl border border-[#dce7e1] object-contain" /> : null}
      <input type="file" aria-label="Upload a picture" accept="image/png,image/jpeg,image/gif,image/webp" disabled={busy} className="mt-2 block w-full text-xs font-normal" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ""; }} />
      <input aria-label="Picture address" className={box} value={value} placeholder="Or paste an https address, or one copied from Media" onChange={(event) => onChange(event.target.value)} />
      <p className="mt-1 text-xs font-normal text-[#718079]">{busy ? "Uploading…" : "PNG, JPEG, GIF or WebP, up to 3 MB."}</p>
      {value ? <button type="button" className={danger} onClick={() => onChange("")}>Remove picture</button> : null}
    </fieldset>
  );
}

function Group({ def, value, onChange }: { def: Field; value: Content[]; onChange: (next: Content[]) => void }) {
  const fields = def.fields ?? [];
  const full = value.length >= (def.max ?? 40);
  const move = (from: number, to: number) => { const next = [...value]; [next[from], next[to]] = [next[to], next[from]]; onChange(next); };
  return (
    <fieldset>
      <legend className="text-sm font-semibold">{def.label}</legend>
      <div className="mt-2 space-y-3">
        {value.map((entry, index) => (
          <details key={index} className="rounded-xl border border-[#dce7e1] bg-white">
            <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-[#164d40]">{index + 1}. {entry[fields[0]?.name] || "Untitled"}</summary>
            <div className="space-y-3 border-t border-[#e8efeb] p-4">
              <FieldsForm fields={fields} value={entry} onChange={(next) => onChange(value.map((item, i) => (i === index ? next : item)))} />
              <div className="flex gap-4">
                <button type="button" className={action} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={14} className="inline" /> Move up</button>
                <button type="button" className={action} disabled={index === value.length - 1} onClick={() => move(index, index + 1)}><ArrowDown size={14} className="inline" /> Move down</button>
                <button type="button" className={danger} onClick={() => { if (window.confirm("Remove this entry? It takes effect when you save.")) onChange(value.filter((_, i) => i !== index)); }}><Trash2 size={14} className="inline" /> Remove</button>
              </div>
            </div>
          </details>
        ))}
      </div>
      <button type="button" className={`${secondary} mt-3`} disabled={full} onClick={() => onChange([...value, defaultsOf(fields)])}><Plus size={14} className="inline" /> Add</button>
      {full ? <span className="ml-3 text-xs text-[#718079]">That is the most this section holds.</span> : null}
    </fieldset>
  );
}

