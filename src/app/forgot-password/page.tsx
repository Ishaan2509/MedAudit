"use client";
import { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { forgotPassword } from "@/lib/remote";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { toast.error("Enter a valid email address"); return; }
    setBusy(true);
    const result = await forgotPassword(email.trim());
    setBusy(false);
    if (!result.ok) { toast.error(result.message ?? "Could not send the email. Try again."); return; }
    setSent(true);
  }
  return (
    <main className="grid min-h-screen place-items-center bg-[#fffbf7] px-6 py-12">
      <div className="w-full max-w-md">
        <Link href="/" aria-label="Daavios home page" className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-white">D</span><span className="font-serif text-xl font-bold text-[#164d40]">Daavios</span></Link>
        <h1 className="font-serif text-3xl text-[#164d40]">Reset your password</h1>
        {sent ? <>
          <p className="mt-4 rounded-xl bg-[#f0f8f4] p-4 text-sm leading-6 text-[#65756f]">If an account uses <b>{email.trim()}</b>, we have emailed it a link to choose a new password. The link works for one hour. Check your spam folder if you do not see it.</p>
          <Link href="/login" className="mt-6 inline-block text-sm font-semibold text-[#1e7a5f]">Back to sign in</Link>
        </> : <form onSubmit={submit} className="mt-6 space-y-5">
          <p className="text-sm text-[#718079]">Enter the email you signed up with. This also works if you joined with Google and want to add a password.</p>
          <label className="block text-sm font-semibold">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} className="mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]" /></label>
          <button disabled={busy} className="h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">Email me a reset link</button>
          <Link href="/login" className="inline-block text-sm font-semibold text-[#1e7a5f]">Back to sign in</Link>
        </form>}
      </div>
    </main>
  );
}
