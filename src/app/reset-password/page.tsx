"use client";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { resetPassword } from "@/lib/remote";

export default function ResetPasswordPage() { return <Suspense fallback={null}><ResetForm /></Suspense>; }

function ResetForm() {
  const router = useRouter();
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password.length < 8) { toast.error("Choose a password of at least 8 characters"); return; }
    if (password !== confirm) { toast.error("The two passwords do not match"); return; }
    setBusy(true);
    const result = await resetPassword(token, password);
    setBusy(false);
    if (!result.ok) { toast.error(result.message ?? "Could not reset the password"); return; }
    toast.success("Password changed. Sign in with your new password.");
    router.replace("/login");
  }
  const input = "mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]";
  return (
    <main className="grid min-h-screen place-items-center bg-[#fffbf7] px-6 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-white">M</span><span className="font-serif text-xl font-bold text-[#164d40]">MedAudit</span></div>
        <h1 className="font-serif text-3xl text-[#164d40]">Choose a new password</h1>
        {!token ? <p className="mt-4 rounded-xl bg-[#fffaf0] p-4 text-sm text-[#80611f]">This link is incomplete. <Link href="/forgot-password" className="font-semibold underline">Request a new one</Link>.</p> :
          <form onSubmit={submit} className="mt-6 space-y-5">
            <label className="block text-sm font-semibold">New password (at least 8 characters)<input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" className={input} /></label>
            <label className="block text-sm font-semibold">Confirm new password<input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" className={input} /></label>
            <button disabled={busy} className="h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">Change password</button>
            <p className="text-xs text-[#718079]">Links expire after one hour and work once. <Link href="/forgot-password" className="font-semibold text-[#1e7a5f]">Request a new link</Link></p>
          </form>}
      </div>
    </main>
  );
}
