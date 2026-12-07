"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { DEMO_PATIENT, DEMO_REVIEWER, DEMO_STAFF, getSession, setSession } from "@/lib/session";
import { API_MODE, getAuthOptions, register, requestOtp, signIn, verifyMfa, verifyOtp, type AuthOptions, type OtpPurpose } from "@/lib/remote";
import { Eye, EyeOff, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

export default function LoginPage() {
  return <Suspense fallback={null}><LoginForm /></Suspense>;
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
  const [mobile,setMobile]=useState(API_MODE?"":"98765 43210");
  const [password,setPassword]=useState(API_MODE?"":"demo-password");
  const [name,setName]=useState("");
  const [creating,setCreating]=useState(API_MODE&&searchParams.get("mode")==="signup");
  const [busy,setBusy]=useState(false);
  // API mode extras: sign in with an SMS code, create an account with a code, reset a password, staff second step.
  const [options,setOptions]=useState<AuthOptions|null>(null);
  const [flow,setFlow]=useState<null|OtpPurpose|"mfa">(null);
  const [codeSent,setCodeSent]=useState(false);
  const [code,setCode]=useState("");
  const [hint,setHint]=useState("");
  useEffect(()=>{if(API_MODE)void getAuthOptions().then(setOptions);},[]);
  const devHint=(devCode?:string)=>{if(devCode)toast.info(`Development code: ${devCode}`);};
  const sendCode=async (purpose:OtpPurpose)=>{
    const digits=mobile.replace(/\D/g,"");
    if(!/^[6-9]\d{9}$/.test(digits)){toast.error("Enter a valid 10-digit Indian mobile number");return;}
    if(purpose==="register"&&name.trim().length<2){toast.error("Enter your full name");return;}
    setBusy(true);const result=await requestOtp(digits,purpose);setBusy(false);
    if(!result.ok){toast.error(result.message);return;}
    setCodeSent(true);toast.success("If this number can receive a code, it has been sent by SMS. It expires in 5 minutes.");devHint(result.devCode);
  };
  const checkCode=async ()=>{
    const digits=mobile.replace(/\D/g,"");
    if(!/^\d{4,8}$/.test(code.trim())){toast.error("Enter the code from the SMS");return;}
    if(flow==="mfa"){setBusy(true);const result=await verifyMfa(code.trim());setBusy(false);if(!result.ok){toast.error(result.message);return;}toast.success("Signed in");landAfterSignIn();return;}
    if(!flow)return;
    if(flow==="reset"&&password.length<8){toast.error("Choose a new password of at least 8 characters");return;}
    setBusy(true);const result=await verifyOtp({mobile:digits,purpose:flow,code:code.trim(),name:flow==="register"?name:undefined,password:flow==="reset"?password:undefined});setBusy(false);
    if(!result.ok){toast.error(result.message);return;}
    if(result.reset){toast.success("Password changed. Sign in with your new password.");setFlow(null);setCodeSent(false);setCode("");setPassword("");return;}
    toast.success(flow==="register"?"Account created":"Signed in");landAfterSignIn();
  };
  const startFlow=(next:null|OtpPurpose)=>{setFlow(next);setCodeSent(false);setCode("");setCreating(false);};
  const showDemoLogins=!API_MODE||process.env.NEXT_PUBLIC_SHOW_DEMO_LOGINS==="true";
  const landAfterSignIn=() => {
    const role=getSession()?.role??"patient";
    const safe = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") && (role === "staff") === nextPath.startsWith("/admin");
    router.push(safe ? nextPath : role === "staff" ? "/admin/dashboard" : "/dashboard");
  };
  const apiSubmit=async () => {
    const digits=mobile.replace(/\D/g,"");
    if(!/^[6-9]\d{9}$/.test(digits)){toast.error("Enter a valid 10-digit Indian mobile number");return;}
    if(!password){toast.error("Enter your password");return;}
    if(creating&&name.trim().length<2){toast.error("Enter your full name");return;}
    setBusy(true);
    const result=creating?await register(name,digits,password):await signIn(digits,password);
    setBusy(false);
    if(!result.ok&&"mfaRequired" in result){setFlow("mfa");setHint(result.mobileHint);setCode("");devHint(result.devCode);toast.info(`Enter the code sent to ${result.mobileHint}`);return;}
    if(!result.ok){toast.error(result.message);return;}
    toast.success(creating?"Account created":"Signed in");
    landAfterSignIn();
  };
  const apiDemo=async (mobileNumber:string) => {
    setBusy(true);const result=await signIn(mobileNumber,"Demo@12345");setBusy(false);
    if(!result.ok&&"mfaRequired" in result){setMobile(mobileNumber);setFlow("mfa");setHint(result.mobileHint);setCode("");devHint(result.devCode);return;}
    if(!result.ok){toast.error(result.message);return;}
    landAfterSignIn();
  };
  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_.95fr]">
      <section className="hidden flex-col justify-between bg-[#164d40] p-12 text-white lg:flex">
        <div className="flex items-center gap-3"><span className="grid h-11 w-11 place-items-center rounded-xl bg-white text-xl font-bold text-[#164d40]">M</span><span className="font-serif text-2xl">MedAudit</span></div>
        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#a7d7c5]">Understand your bill</p>
          <h1 className="mt-5 font-serif text-5xl leading-tight">Clear answers for difficult medical bills.</h1>
          <p className="mt-5 max-w-md text-lg leading-8 text-[#dceae5]">Review charges, understand insurance deductions and prepare a well-supported next step.</p>
        </div>
        <p className="text-xs text-[#b8cbc4]">For healthcare decision support. MedAudit does not provide legal advice.</p>
      </section>
      <section className="grid place-items-center bg-[#fffbf7] px-6 py-12">
        <div className="w-full max-w-md">
          <div className="mb-10 flex items-center gap-3 lg:hidden"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-white">M</span><span className="font-serif text-xl font-bold text-[#164d40]">MedAudit</span></div>
          {API_MODE&&flow?<CodeFlow flow={flow} hint={hint} codeSent={codeSent||flow==="mfa"} busy={busy} mobile={mobile} setMobile={setMobile} name={name} setName={setName} code={code} setCode={setCode} password={password} setPassword={setPassword} onSend={()=>flow!=="mfa"&&void sendCode(flow)} onVerify={()=>void checkCode()} onBack={()=>startFlow(null)}/>:<>
          <h2 className="font-serif text-3xl text-[#164d40]">{creating?"Create your account":"Welcome back"}</h2>
          <p className="mt-2 text-sm text-[#718079]">{creating?"Patients can register here. Internal staff accounts are created by an administrator.":"Sign in to continue to your cases."}</p>
          <form className="mt-8 space-y-5" onSubmit={(e) => { e.preventDefault();if(API_MODE){void apiSubmit();return;}const digits=mobile.replace(/\D/g,"");if(!/^[6-9]\d{9}$/.test(digits)){toast.error("Enter a valid 10-digit Indian mobile number");return;}if(!password.trim()){toast.error("Enter the demo password");return;}toast.success("Signed in to the patient demo");go("patient"); }}>
            {API_MODE&&creating?<label className="block text-sm font-semibold">Full name<input className="mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]" value={name} onChange={(event)=>setName(event.target.value)} autoComplete="name"/></label>:null}
            <label className="block text-sm font-semibold">Mobile number<div className="mt-2 flex h-12 items-center rounded-xl border border-[#dce7e1] bg-white px-3 focus-within:border-[#1e7a5f]"><span className="mr-3 border-r border-[#dce7e1] pr-3 text-sm text-[#718079]">+91</span><input className="h-full flex-1 outline-none" value={mobile} onChange={(event)=>setMobile(event.target.value)} inputMode="numeric" autoComplete="tel-national" maxLength={14} aria-label="Mobile number" /></div></label>
            <label className="block text-sm font-semibold">Password<div className="mt-2 flex h-12 items-center rounded-xl border border-[#dce7e1] bg-white px-3 focus-within:border-[#1e7a5f]"><input type={show ? "text" : "password"} className="h-full flex-1 outline-none" value={password} onChange={(event)=>setPassword(event.target.value)} autoComplete="current-password" aria-label="Password" /><button type="button" onClick={() => setShow(!show)} aria-label="Toggle password">{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>
            <button disabled={busy} className="h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">{creating?"Create account":"Sign in"}</button>
          </form>
          {API_MODE?<div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">{options?.otp?<><button type="button" onClick={()=>startFlow("login")} className="text-sm font-semibold text-[#1e7a5f]">Sign in with an SMS code</button><button type="button" onClick={()=>startFlow("register")} className="text-sm font-semibold text-[#1e7a5f]">New here? Create an account</button><button type="button" onClick={()=>startFlow("reset")} className="text-sm font-semibold text-[#1e7a5f]">Forgot password?</button></>:<button type="button" onClick={()=>setCreating(!creating)} className="text-sm font-semibold text-[#1e7a5f]">{creating?"I already have an account":"New here? Create an account"}</button>}</div>:<button onClick={() => toast.info("Password recovery is not available in this frontend demo") } className="mt-5 text-sm font-semibold text-[#1e7a5f]">Forgot password?</button>}
          </>}
          {showDemoLogins&&!flow?<div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={() => API_MODE?void apiDemo("9876543210"):go("patient")} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]">Patient demo</button>
            <button onClick={() => API_MODE?void apiDemo("9000000001"):go("staff")} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]">Internal demo</button><button onClick={() => API_MODE?void apiDemo("9000000002"):go("staff", true)} className="h-11 rounded-xl border border-[#dce7e1] text-sm font-semibold text-[#164d40]" title="A second internal user, needed to approve rules drafted by the first (maker-checker)">Internal demo (2nd reviewer)</button>
          </div>:null}
          {!API_MODE?<div className="mt-8 flex items-center gap-2 rounded-xl bg-[#f0f8f4] p-4 text-xs leading-5 text-[#65756f]"><ShieldCheck size={18} className="shrink-0 text-[#1e7a5f]" />Demo account: use any valid Indian mobile number and password.</div>:null}
        </div>
      </section>
    </main>
  );
}

const field="mt-2 h-12 w-full rounded-xl border border-[#dce7e1] bg-white px-3 font-normal outline-none focus:border-[#1e7a5f]";
function CodeFlow(props:{flow:OtpPurpose|"mfa";hint:string;codeSent:boolean;busy:boolean;mobile:string;setMobile:(v:string)=>void;name:string;setName:(v:string)=>void;code:string;setCode:(v:string)=>void;password:string;setPassword:(v:string)=>void;onSend:()=>void;onVerify:()=>void;onBack:()=>void}) {
  const {flow,codeSent,busy}=props;
  const title=flow==="mfa"?"Confirm it's you":flow==="register"?"Create your account":flow==="reset"?"Reset your password":"Sign in with an SMS code";
  const intro=flow==="mfa"?`Staff accounts need a second step. Enter the code sent to ${props.hint}.`:flow==="register"?"We will text a code to confirm your number. Internal staff accounts are created by an administrator.":flow==="reset"?"We will text a code to the number on your account.":"We will text a one-time code to your number.";
  return <div>
    <h2 className="font-serif text-3xl text-[#164d40]">{title}</h2>
    <p className="mt-2 text-sm text-[#718079]">{intro}</p>
    <form className="mt-8 space-y-5" onSubmit={(event)=>{event.preventDefault();if(codeSent)props.onVerify();else props.onSend();}}>
      {flow==="register"?<label className="block text-sm font-semibold">Full name<input className={field} value={props.name} onChange={(event)=>props.setName(event.target.value)} autoComplete="name" disabled={codeSent}/></label>:null}
      {flow!=="mfa"?<label className="block text-sm font-semibold">Mobile number<input className={field} value={props.mobile} onChange={(event)=>props.setMobile(event.target.value)} inputMode="numeric" autoComplete="tel-national" maxLength={14} disabled={codeSent}/></label>:null}
      {codeSent?<label className="block text-sm font-semibold">Code from the SMS<input className={field} value={props.code} onChange={(event)=>props.setCode(event.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={8} autoFocus/></label>:null}
      {codeSent&&flow==="reset"?<label className="block text-sm font-semibold">New password (at least 8 characters; 12 for staff)<input type="password" className={field} value={props.password} onChange={(event)=>props.setPassword(event.target.value)} autoComplete="new-password"/></label>:null}
      <button disabled={busy} className="h-12 w-full rounded-xl bg-[#1e7a5f] text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60">{codeSent?(flow==="reset"?"Change password":"Continue"):"Send code"}</button>
    </form>
    <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2">
      {codeSent&&flow!=="mfa"?<button type="button" onClick={props.onSend} className="text-sm font-semibold text-[#1e7a5f]">Send a new code</button>:null}
      <button type="button" onClick={props.onBack} className="text-sm font-semibold text-[#1e7a5f]">Back to password sign-in</button>
    </div>
  </div>;
}
