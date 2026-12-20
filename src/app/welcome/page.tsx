"use client";
import { PasswordInput } from "@/components/PasswordInput";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { API_MODE, refreshMe, savePreferences, setInitialPassword, useOnboarding } from "@/lib/remote";
import { setLanguage, useLanguage, type Language } from "@/lib/i18n-store";
import { homeFor, useSession } from "@/lib/session";
import { analytics } from "@/lib/analytics";

/** First sign-in: choose a language, and (for Google sign-ups) create a password so email sign-in works too. */
export default function WelcomePage() { return <Suspense fallback={null}><Welcome /></Suspense>; }

function Welcome() {
  const router = useRouter();
  const params = useSearchParams();
  const session = useSession();
  const onboarding = useOnboarding();
  const current = useLanguage();
  const [language, setChoice] = useState<Language>(current);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const rawNext = params.get("next");
  const next = rawNext && rawNext.startsWith("/") && !rawNext.startsWith("//") && !rawNext.startsWith("/admin") ? rawNext : "/dashboard";
  useEffect(() => { if (API_MODE) void refreshMe(); }, []);
  // The server adds joined=google only when Google sign-in has just created the account: count it once, then drop the marker.
  useEffect(() => {
    if (params.get("joined") !== "google") return;
    analytics.signUp("google");
    const url = new URL(window.location.href);
    url.searchParams.delete("joined");
    window.history.replaceState(null, "", url);
  }, [params]);
  useEffect(() => { if (!session) router.replace("/login"); else if (session.role !== "patient") router.replace(homeFor(session.role)); }, [session, router]);
  // Already finished (or nothing to do): go on to the app.
  useEffect(() => { if (onboarding && !onboarding.language && !onboarding.password) router.replace(next); }, [onboarding, next, router]);
  if (!session || !onboarding) return <p className="p-8 text-sm text-[#6b7f76]" role="status">Loading…</p>;

  const pick = (value: Language) => { setChoice(value); setLanguage(value); };
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (onboarding?.password) {
      if (password.length < 8) { toast.error(language === "Hindi" ? "पासवर्ड कम से कम 8 अक्षरों का रखें" : "Choose a password of at least 8 characters"); return; }
      if (password !== confirm) { toast.error(language === "Hindi" ? "दोनों पासवर्ड एक जैसे नहीं हैं" : "The two passwords do not match"); return; }
    }
    setBusy(true);
    if (onboarding?.language && !(await savePreferences({ language, email: true }))) { setBusy(false); toast.error("Could not save your language. Try again."); return; }
    if (onboarding?.password) {
      const result = await setInitialPassword(password);
      if (!result.ok) { setBusy(false); toast.error(result.message ?? "Could not set the password"); return; }
    }
    setBusy(false);
    router.replace(next);
  }
  const hi = language === "Hindi";
  const option = (value: Language, label: string, hint: string) => (
    <button type="button" onClick={() => pick(value)} aria-pressed={language === value} className={`rounded-xl border p-4 text-left ${language === value ? "border-[#1e7a5f] bg-[#f0f8f4]" : "border-[#dce7e1] bg-white hover:border-[#a7d7c5]"}`}>
      <span className="block text-base font-semibold text-[#164d40]">{label}</span><span className="mt-1 block text-xs text-[#718079]">{hint}</span>
    </button>
  );
  const input = "mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]";
  return (
    <main className="grid min-h-screen place-items-center bg-[#fffbf7] px-6 py-12">
      <form onSubmit={submit} className="w-full max-w-lg">
        <div className="mb-8 flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-white">D</span><span className="font-serif text-xl font-bold text-[#164d40]">Daavios</span></div>
        <h1 className="font-serif text-3xl text-[#164d40]">{hi ? `स्वागत है, ${session.name.split(" ")[0]}` : `Welcome, ${session.name.split(" ")[0]}`}</h1>
        <p className="mt-2 text-sm text-[#718079]">{hi ? "शुरू करने से पहले दो छोटी बातें।" : "Two quick things before you start."}</p>
        {onboarding.language ? <section className="mt-8">
          <h2 className="text-sm font-semibold">{hi ? "आप किस भाषा में Daavios इस्तेमाल करना चाहेंगे?" : "Which language would you like to use Daavios in?"}</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">{option("English", "English", "Use the app in English")}{option("Hindi", "हिन्दी", "ऐप हिन्दी में इस्तेमाल करें")}</div>
          <p className="mt-3 text-xs text-[#718079]">{hi ? "आप इसे कभी भी अपनी प्रोफ़ाइल और सेटिंग्स में बदल सकते हैं।" : "You can change this at any time in your profile and settings."}</p>
        </section> : null}
        {onboarding.password ? <section className="mt-8">
          <h2 className="text-sm font-semibold">{hi ? "पासवर्ड बनाएँ" : "Create a password"}</h2>
          <p className="mt-1 text-xs text-[#718079]">{hi ? "आपने Google से साइन अप किया है। पासवर्ड बनाने पर आप बाद में अपने ईमेल और पासवर्ड से भी साइन इन कर सकेंगे।" : "You signed up with Google. A password lets you also sign in later with your email and password."}</p>
          <label className="mt-4 block text-sm font-semibold">{hi ? "पासवर्ड (कम से कम 8 अक्षर)" : "Password (at least 8 characters)"}<PasswordInput value={password} onChange={setPassword} className={input} /></label>
          <label className="mt-4 block text-sm font-semibold">{hi ? "पासवर्ड दोबारा लिखें" : "Confirm password"}<PasswordInput value={confirm} onChange={setConfirm} className={input} /></label>
        </section> : null}
        <button disabled={busy} className="mt-8 h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">{hi ? "आगे बढ़ें" : "Continue"}</button>
      </form>
    </main>
  );
}
