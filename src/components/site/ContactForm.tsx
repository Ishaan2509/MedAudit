"use client";
import Link from "next/link";
import { useState } from "react";
import { apiCall } from "@/lib/remote";
import { analytics } from "@/lib/analytics";
import { input, label, submit, trap } from "./fields";

export function ContactForm({ topics, topic, consent, success }: { topics: string[]; topic?: string; consent: string; success: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(undefined);
    const reply = await apiCall("/site/enquiries", { method: "POST", body: JSON.stringify({ ...values, consent: values.consent === "on" }) });
    setBusy(false);
    if (reply.status === 201) { analytics.enquirySent(String(values.topic ?? "")); setSent(true); }
    else setError(reply.message ?? "Your message could not be sent. Please try again.");
  };

  if (sent) return <p role="status" className="mt-4 rounded-2xl bg-sage-soft p-5 font-semibold text-forest">{success}</p>;
  return (
    <form onSubmit={(event) => void send(event)} className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className={label}>Your name<input name="name" required maxLength={100} autoComplete="name" className={input} /></label>
      <label className={label}>Email<input name="email" type="email" required maxLength={254} autoComplete="email" className={input} /></label>
      <label className={label}>Phone (optional)<input name="phone" type="tel" maxLength={30} autoComplete="tel" className={input} /></label>
      <label className={label}>Topic
        <select name="topic" className={input} defaultValue={topics.includes(topic ?? "") ? topic : topics[0]}>
          {topics.map((item) => <option key={item}>{item}</option>)}
        </select>
      </label>
      <label className={`${label} sm:col-span-2`}>Message<textarea name="message" required rows={6} maxLength={4000} className={input} /></label>
      <div className={trap} aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <label className="flex items-start gap-3 text-sm leading-6 text-ink sm:col-span-2">
        <input type="checkbox" name="consent" required className="mt-1 h-4 w-4 shrink-0" />
        <span>{consent} <Link href="/privacy" className="font-semibold text-forest underline">Read the Privacy Policy</Link></span>
      </label>
      {error ? <p role="alert" className="text-sm font-semibold text-[#9c4a3b] sm:col-span-2">{error}</p> : null}
      <div className="sm:col-span-2"><button type="submit" disabled={busy} className={submit}>{busy ? "Sending…" : "Send message"}</button></div>
    </form>
  );
}
