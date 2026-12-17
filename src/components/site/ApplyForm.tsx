"use client";
import Link from "next/link";
import { useState } from "react";
import { RESUME_MAX_BYTES } from "@/lib/cms/collections";
import { apiCall } from "@/lib/remote";
import { input, label, submit, trap } from "./fields";

const base64 = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

export function ApplyForm({ jobId, consent, success }: { jobId: string; consent: string; success: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("resume") as File;
    if (file.size > RESUME_MAX_BYTES) return setError("Your CV must be 3 MB or smaller");
    data.delete("resume");
    const values = Object.fromEntries(data);
    setBusy(true);
    setError(undefined);
    const reply = await apiCall("/site/applications", { method: "POST", body: JSON.stringify({ ...values, jobId, consent: values.consent === "on", resume: { name: file.name, data: await base64(file) } }) });
    setBusy(false);
    if (reply.status === 201) setSent(true);
    else setError(reply.message ?? "Your application could not be sent. Please try again.");
  };

  if (sent) return <p role="status" className="rounded-2xl bg-sage-soft p-5 font-semibold text-forest">{success}</p>;
  return (
    <form onSubmit={(event) => void send(event)} className="grid max-w-2xl gap-4 rounded-3xl border border-forest/10 bg-white p-6 sm:grid-cols-2 sm:p-8">
      <label className={label}>Your name<input name="name" required maxLength={100} autoComplete="name" className={input} /></label>
      <label className={label}>Email<input name="email" type="email" required maxLength={254} autoComplete="email" className={input} /></label>
      <label className={label}>Phone<input name="phone" type="tel" required maxLength={30} autoComplete="tel" className={input} /></label>
      <label className={label}>LinkedIn or portfolio (optional)<input name="profile" type="url" maxLength={500} placeholder="https://" className={input} /></label>
      <label className={`${label} sm:col-span-2`}>Why you are a good fit (optional)<textarea name="cover" rows={5} maxLength={4000} className={input} /></label>
      <label className={`${label} sm:col-span-2`}>Your CV (PDF, up to 3 MB)<input name="resume" type="file" accept="application/pdf,.pdf" required className="mt-1 block w-full text-sm font-normal" /></label>
      <div className={trap} aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="flex items-start gap-3 text-sm leading-6 text-ink sm:col-span-2">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0" />
        <span>{consent} <Link href="/privacy" className="font-semibold text-forest underline">Read the Privacy Policy</Link></span>
      </label>
      {error ? <p role="alert" className="text-sm font-semibold text-[#9c4a3b] sm:col-span-2">{error}</p> : null}
      <div className="sm:col-span-2"><button type="submit" disabled={busy} className={submit}>{busy ? "Sending…" : "Send application"}</button></div>
    </form>
  );
}
