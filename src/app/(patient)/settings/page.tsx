"use client";
import { useState } from "react";
import { toast } from "sonner";
import { API_MODE } from "@/lib/remote";
import { resetMockState, setConsent, useCases, useSession } from "@/lib/services";
import type { ConsentPurpose } from "@/lib/services";

const PREFS_KEY = "medaudit-prefs-v1";
type Prefs = { language: string; sms: boolean; email: boolean };
const DEFAULT_PREFS: Prefs = { language: "English", sms: true, email: true };

function loadPrefs(): Prefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...JSON.parse(raw) } : DEFAULT_PREFS;
  } catch { return DEFAULT_PREFS; }
}
function savePrefs(prefs: Prefs) {
  try { window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs)); return true; } catch { return false; }
}

const unavailable = ["Contact information", "Patient profiles and dependents", "Account security"];
const purposes: Array<[ConsentPurpose, string]> = [["expertReview", "Expert review by an analyst"], ["thirdPartyProcessing", "Optional third-party processing"]];

export default function SettingsPage() {
  const session = useSession();
  const [prefs, setPrefs] = useState<Prefs>(loadPrefs);
  const cases = useCases().filter((item) => item.ownerId === (session?.userId ?? "user-ananya"));
  const update = (next: Prefs) => { setPrefs(next); if (!savePrefs(next)) toast.error("Your browser blocked saving preferences; they will reset on reload."); };
  return <div className="mx-auto max-w-4xl"><header><p className="text-sm text-[#718079]">Account preferences</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Profile & settings</h1></header>
    <div className="mt-6 space-y-5">
      <section className="surface p-5"><h2 className="font-semibold">Personal information</h2><div className="mt-4 grid gap-4 sm:grid-cols-2">
        <label className="text-sm text-[#718079]">Full name<input value={session?.name ?? ""} readOnly className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] bg-[#f8fbf9] px-3 text-[#26352f] outline-none"/></label>
        <label className="text-sm text-[#718079]">Preferred language<select value={prefs.language} onChange={(event) => update({ ...prefs, language: event.target.value })} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] bg-white px-3 text-[#26352f] outline-none"><option>English</option><option>हिन्दी (Hindi)</option></select></label>
      </div><p className="mt-3 text-xs text-[#718079]">Your name comes from your sign-in. Your language choice is saved in this browser; the Hindi interface is not available yet, so the app is shown in English for now.</p></section>
      <section className="surface p-5"><h2 className="font-semibold">Caregiver authorization</h2><p className="mt-3 rounded-xl bg-[#f0f8f4] p-4 text-sm leading-6 text-[#65756f]">No caregivers are authorized on this account. Caregiver access is not available in this demo.</p></section>
      <section className="surface p-5"><h2 className="font-semibold">Notification preferences</h2><div className="mt-4 space-y-3">
        <label className="flex items-center justify-between text-sm"><span>SMS case updates</span><input type="checkbox" checked={prefs.sms} onChange={(event) => update({ ...prefs, sms: event.target.checked })}/></label>
        <label className="flex items-center justify-between text-sm"><span>Email notifications</span><input type="checkbox" checked={prefs.email} onChange={(event) => update({ ...prefs, email: event.target.checked })}/></label>
      </div><p className="mt-3 text-xs text-[#718079]">Saved in this browser. The demo does not send SMS or email.</p></section>
      <section className="surface p-5"><h2 className="font-semibold">Privacy and consent</h2><p className="mt-1 text-sm text-[#65756f]">Each case records what you agreed to. You can withdraw optional consents at any time; processing your documents is required for an audit, so to stop it, close the case.</p>
        {cases.length ? <div className="mt-4 space-y-4">{cases.map((item) => <div key={item.id} className="rounded-xl border border-[#e8efeb] p-4"><p className="text-sm font-semibold">{item.id} · {item.hospital}</p><div className="mt-2 space-y-2">{purposes.map(([purpose, label]) => <label key={purpose} className="flex items-center justify-between text-sm"><span>{label}</span><input type="checkbox" checked={item.consents?.[purpose] ?? false} onChange={async (event) => { const result = await setConsent({ caseId: item.id, purpose, granted: event.target.checked, actor: item.patient }); if (result.ok) toast.success(result.message); else toast.error(result.message); }}/></label>)}</div>{item.consentLog?.length ? <p className="mt-2 text-xs text-[#718079]">Last change: {item.consentLog[0].granted ? "granted" : "withdrawn"} {item.consentLog[0].purpose} · {item.consentLog[0].at} · notice {item.consentLog[0].noticeVersion}</p> : <p className="mt-2 text-xs text-[#718079]">No consent changes recorded.</p>}</div>)}</div> : <p className="mt-3 text-sm text-[#65756f]">You have no cases yet.</p>}
      </section>
      {unavailable.map((section) => <section key={section} className="surface p-5"><div className="flex items-center justify-between"><h2 className="font-semibold">{section}</h2><span className="text-xs text-[#718079]">Not available in this demo</span></div></section>)}
    </div>
    {!API_MODE&&<section className="surface mt-5 p-5"><h2 className="font-semibold">Demo data</h2><p className="mt-2 text-sm text-[#65756f]">Restore the original seeded MedAudit state.</p><button onClick={() => { if (!window.confirm("Erase all cases you created and restore the sample data?")) return; resetMockState(); toast.success("Demo data reset"); }} className="mt-4 rounded-lg border border-[#b56555] px-4 py-2 text-sm font-semibold text-[#b56555]">Reset demo data</button></section>}</div>;
}
