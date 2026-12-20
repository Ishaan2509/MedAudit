"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DEMO_PATIENT, DEMO_REVIEWER, DEMO_STAFF, getSession, homeFor, setSession } from "@/lib/session";
import Link from "next/link";
import { InstallApp } from "@/components/pwa/InstallApp";
import { API_MODE, getAuthOptions, googleSignInUrl, register, resendVerification, signIn, type AuthOptions } from "@/lib/remote";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { MfaStep } from "@/components/prd/MfaStep";

const REMEMBER_KEY = "daavios-keep-signed-in";
const noSubscribe = () => () => {};
const readSavedRemember = () => { try { return localStorage.getItem(REMEMBER_KEY) === "1"; } catch { return false; } };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Messages for ?error=… set by the server when "Continue with Google" does not complete.
const GOOGLE_ERRORS: Record<string, string> = {
  "google-unavailable": "Google sign-in is not set up yet. Sign in with your email and password.",
  "google-cancelled": "Google sign-in was cancelled.",
  "google-expired": "That Google sign-in attempt expired. Please try again.",
  "google-unverified": "Your Google account's email address is not verified. Verify it with Google, or use email and password.",
  "google-conflict": "This email is already linked to a different Google account.",
  "google-failed": "Google sign-in did not complete. Please try again.",
  "link-expired": "That email link has expired or was already used. Sign in, and we can send a new one.",
};

export default function LoginPage() {
  return <Suspense fallback={null}><LoginForm /></Suspense>;
}

function GoogleIcon() {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const go = (role: "patient" | "staff", reviewer = false) => {
    setSession(role === "staff" ? (reviewer ? DEMO_REVIEWER : DEMO_STAFF) : DEMO_PATIENT);
    const safe = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && (role === "staff") === nextPath.startsWith("/admin");
    router.push(safe ? nextPath : role === "staff" ? "/admin/dashboard" : "/dashboard");
  };
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState(API_MODE ? "" : "ananya.demo@example.com");
  const [password, setPassword] = useState(API_MODE ? "" : "demo-password");
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(API_MODE && searchParams.get("mode") === "signup");
  const [busy, setBusy] = useState(false);
  // "Keep me signed in for 30 days". Off by default (shared computers); the last choice is remembered on this device.
  const savedRemember = useSyncExternalStore(noSubscribe, readSavedRemember, () => false);
  const [chosen, setChosen] = useState<boolean | null>(null);
  const remember = chosen ?? savedRemember;
  const chooseRemember = (value: boolean) => { setChosen(value); try { localStorage.setItem(REMEMBER_KEY, value ? "1" : "0"); } catch { /* private mode */ } };
  // After sign-up (or a sign-in attempt before confirming) the address we emailed, so the person can ask for another link.
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [options, setOptions] = useState<AuthOptions | null>(null);
  // Staff second step; Google sign-in comes back with ?mfa=<token>&enrolled=0|1.
  const [mfa, setMfa] = useState<{ token: string; enrolled: boolean } | null>(() => { const token = searchParams.get("mfa"); return token ? { token, enrolled: searchParams.get("enrolled") === "1" } : null; });
  const showDemoLogins = !API_MODE || process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS === "true";
  useEffect(() => { if (API_MODE) void getAuthOptions().then(setOptions); }, []);
  useEffect(() => {
    const error = searchParams.get("error");
    if (error && GOOGLE_ERRORS[error]) toast.error(GOOGLE_ERRORS[error]);
    if (searchParams.get("verified")) toast.success("Email confirmed. You can sign in now.");
  }, [searchParams]);
  const landAfterSignIn = () => {
    const role = getSession()?.role ?? "patient";
    const safe = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && (role !== "patient") === nextPath.startsWith("/admin");
    router.push(safe ? nextPath : homeFor(role));
  };
  const validEmail = () => {
    if (!EMAIL.test(email.trim())) { toast.error("Enter a valid email address"); return false; }
    return true;
  };
  const apiSubmit = async () => {
    if (!validEmail()) return;
    if (!password) { toast.error("Enter your password"); return; }
    if (creating && name.trim().length < 2) { toast.error("Enter your full name"); return; }
    if (creating && password.length < 8) { toast.error("Choose a password of at least 8 characters"); return; }
    setBusy(true);
    const result = creating ? await register(name, email.trim(), password, remember) : await signIn(email.trim(), password, remember);
    setBusy(false);
    if (!result.ok) {
      if ("mfa" in result) { setMfa(result.mfa); return; }
      if ("code" in result && result.code === "EMAIL_NOT_VERIFIED") setPendingEmail(email.trim());
      toast.error(result.message);
      return;
    }
    if ("emailSent" in result) {
      setPendingEmail(email.trim()); setCreating(false); setPassword("");
      toast.success(result.emailSent ? "Account created. Check your email to confirm it." : "Account created, but we could not send the email. Use “Resend” below.");
      return;
    }
    toast.success(creating ? "Account created" : "Signed in");
    landAfterSignIn();
  };
  const resend = async () => {
    if (!pendingEmail) return;
    await resendVerification(pendingEmail);
    toast.success("If that address still needs confirming, a new link is on its way. Links can be requested once a minute.");
  };
  const apiDemo = async (demoEmail: string) => {
    setBusy(true); const result = await signIn(demoEmail, "Demo@12345"); setBusy(false);
    if (!result.ok && "mfa" in result) { setMfa(result.mfa); return; }
    if (!result.ok) { toast.error(result.message); return; }
    landAfterSignIn();
  };
  const field = "flex h-12 items-center rounded-xl border border-[#dce7e1] bg-white px-3 focus-within:border-[#1e7a5f]";
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_.95fr]">
      <section className="hidden flex-col justify-between bg-[#164d40] p-12 text-white lg:flex">
        <Link href="/" aria-label="Daavios home page" className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-xl font-bold text-[#164d40]">D</span><span className="font-serif text-2xl">Daavios</span></Link>
        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a7d7c5]">Understand your bill</p>
          <h1 className="mt-5 font-serif text-5xl leading-tight">Clear answers for difficult medical bills.</h1>
          <p className="mt-5 max-w-md text-lg leading-8 text-[#dceae5]">Review charges, understand insurance deductions and prepare a well-supported next step.</p>
        </div>
        <p className="text-xs text-[#b8cbc4]">For healthcare decision support. Daavios does not provide legal advice.</p>
      </section>
      <section className="grid place-items-center bg-[#fffbf7] px-6 py-12">
        <div className="w-full max-w-md">
          <Link href="/" aria-label="Daavios home page" className="mb-10 flex items-center gap-3 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-white">D</span><span className="font-serif text-xl font-bold text-[#164d40]">Daavios</span></Link>
          <h2 className="font-serif text-3xl text-[#164d40]">{creating ? "Create your account" : "Welcome back"}</h2>
          <p className="mt-2 text-sm text-[#718079]">{creating ? "Patients can register here. Internal staff accounts are created by an administrator." : "Sign in to continue to your cases."}</p>
          {pendingEmail ? <div className="mt-6 rounded-xl border border-[#cfe5da] bg-[#f0f8f4] p-4 text-sm leading-6 text-[#34554a]" role="status">
            <p className="font-semibold text-[#164d40]">Confirm your email</p>
            <p className="mt-1">We sent a link to <b>{pendingEmail}</b>. Open it to finish setting up your account, then sign in here. Check your spam folder if it does not arrive.</p>
            <button type="button" onClick={() => void resend()} className="mt-2 text-sm font-semibold text-[#1e7a5f] underline">Resend the email</button>
          </div> : null}
          {mfa ? <MfaStep token={mfa.token} enrolled={mfa.enrolled} onDone={landAfterSignIn} onCancel={() => { setMfa(null); router.replace("/login"); }}/> : null}
          {!mfa && API_MODE && options?.google ? <>
            <a href={googleSignInUrl(nextPath, remember)} className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-[#dce7e1] bg-white text-sm font-semibold text-[#26352f] hover:bg-[#f8fbf9]"><GoogleIcon />Continue with Google</a>
            <div className="mt-6 flex items-center gap-3 text-xs text-[#98a49f]"><span className="h-px flex-1 bg-[#e3ebe7]" />or use your email<span className="h-px flex-1 bg-[#e3ebe7]" /></div>
          </> : null}
          <form hidden={!!mfa} className={`${API_MODE && options?.google ? "mt-6" : "mt-8"} space-y-5`} onSubmit={(e) => { e.preventDefault(); if (API_MODE) { void apiSubmit(); return; } if (!validEmail()) return; if (!password.trim()) { toast.error("Enter the demo password"); return; } toast.success("Signed in to the patient demo"); go("patient"); }}>
            {API_MODE && creating ? <label className="block text-sm font-semibold">Full name<input className="mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]" value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></label> : null}
            <label className="block text-sm font-semibold">Email<div className={`mt-2 ${field}`}><input type="email" className="h-full flex-1 font-normal outline-none" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" maxLength={254} aria-label="Email" /></div></label>
            <label className="block text-sm font-semibold">Password<div className={`mt-2 ${field}`}><input type={show ? "text" : "password"} className="h-full flex-1 font-normal outline-none" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={creating ? "new-password" : "current-password"} aria-label="Password" /><button type="button" onClick={() => setShow(!show)} aria-label="Toggle password">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            {API_MODE ? <label className="flex cursor-pointer items-center gap-2.5 text-sm text-[#52635d]"><input type="checkbox" checked={remember} onChange={(event) => chooseRemember(event.target.checked)} className="h-4 w-4 accent-[#1e7a5f]" />Keep me signed in for 30 days</label> : null}
            <button disabled={busy} className="h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">{creating ? "Create account" : "Sign in"}</button>
            {creating && <p className="text-center text-xs text-[#718079]">By creating an account you agree to how we handle your data, described in our <a href="/privacy" className="font-medium text-[#1e7a5f] underline">Privacy Policy</a>.</p>}
          </form>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
            {API_MODE ? <button type="button" onClick={() => setCreating(!creating)} className="text-sm font-semibold text-[#1e7a5f]">{creating ? "I already have an account" : "New here? Create an account"}</button> : null}
            {!creating ? (API_MODE && options?.email ? <Link href="/forgot-password" className="text-sm font-semibold text-[#1e7a5f]">Forgot password?</Link> : <button type="button" onClick={() => toast.info(API_MODE ? "Password reset by email is not available yet." : "Password recovery is not available in this frontend demo")} className="text-sm font-semibold text-[#1e7a5f]">Forgot password?</button>) : null}
          </div>
          {showDemoLogins ? <div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={() => API_MODE ? void apiDemo("ananya.demo@example.com") : go("patient")} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]">Patient demo</button>
            <button onClick={() => API_MODE ? void apiDemo("mehra.demo@example.com") : go("staff")} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]">Internal demo</button><button onClick={() => API_MODE ? void apiDemo("iyer.demo@example.com") : go("staff", true)} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]" title="A second internal user, needed to approve rules drafted by the first (maker-checker)">Internal demo (2nd reviewer)</button>{API_MODE ? <button onClick={() => void apiDemo("admin.demo@example.com")} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]">Website admin demo</button> : null}
          </div> : null}
          {!API_MODE ? <div className="mt-8 flex items-center gap-2 rounded-xl bg-[#f0f8f4] p-4 text-xs leading-5 text-[#65756f]"><ShieldCheck size={18} className="shrink-0 text-[#1e7a5f]" />Demo account: use any valid email address and password.</div> : null}
          <div className="mt-6 flex justify-center text-center"><InstallApp /></div>
        </div>
      </section>
    </main>
  );
}
