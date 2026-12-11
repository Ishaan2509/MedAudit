"use client";
// Staff second step: enrol an authenticator app (first time) and enter the 6-digit code.
import { useEffect, useState } from "react";
import { startMfaSetup, verifyMfaCode } from "@/lib/remote";
import { toast } from "sonner";

export function MfaStep({ token, enrolled, onDone, onCancel }: { token?: string; enrolled: boolean; onDone: () => void; onCancel?: () => void }) {
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (enrolled) return;
    let live = true;
    void startMfaSetup(token).then((result) => { if (!live) return; if (result.ok) setSetup(result); else toast.error(result.message); });
    return () => { live = false; };
  }, [enrolled, token]);
  const submit = async () => {
    if (!/^\d{6}$/.test(code)) { toast.error("Enter the 6-digit code"); return; }
    setBusy(true); const result = await verifyMfaCode(code, token); setBusy(false);
    if (!result.ok) { toast.error(result.message); setCode(""); return; }
    toast.success(enrolled ? "Signed in" : "Authenticator app set up");
    onDone();
  };
  return <div className="mt-6 space-y-4 rounded-xl border border-[#dce7e1] bg-white p-5">
    <h3 className="font-semibold text-[#164d40]">{enrolled ? "Enter your authenticator code" : "Set up an authenticator app"}</h3>
    {!enrolled ? <div className="space-y-2 text-sm text-[#52635d]">
      <p>Staff accounts need a second step. In Google Authenticator, Microsoft Authenticator or a similar app, add an account with this setup key (or open the link on the device that has the app):</p>
      {setup ? <><p className="break-all rounded-lg bg-[#f0f8f4] p-3 font-mono text-sm tracking-wider text-[#164d40]" aria-label="Setup key">{setup.secret.match(/.{1,4}/g)?.join(" ")}</p><a className="text-xs text-[#1e7a5f] underline" href={setup.otpauthUrl}>Open in authenticator app</a></> : <p>Preparing a key…</p>}
      <p>Then type the 6-digit code it shows.</p>
    </div> : <p className="text-sm text-[#52635d]">Open your authenticator app and type the current 6-digit code for MedAudit.</p>}
    <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} aria-label="6-digit code" className="h-12 flex-1 rounded-xl border border-[#dce7e1] px-3 text-center font-mono text-lg tracking-[0.4em]"/>
      <button disabled={busy} className="h-12 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white disabled:opacity-60">Verify</button>
    </form>
    {onCancel ? <button type="button" onClick={onCancel} className="text-sm font-semibold text-[#1e7a5f]">Back to sign in</button> : null}
  </div>;
}
