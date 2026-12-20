"use client";
import { API_MODE, MAX_UPLOAD_MB } from "@/lib/remote";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileText, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { createAuditCase } from "@/lib/services";
import { uploadCaseFiles } from "@/lib/remote";
import { analytics } from "@/lib/analytics";

const steps=["Audit type","Hospital details","Insurance","Documents","Consent","Review"];
const types=[
  "Self-pay hospital bill","Cashless insurance shortfall","Reimbursement claim",
  "Rejected or partially settled claim","Interim hospital bill",
];
const documentTypes=["Itemized bill","Estimate","Pharmacy bill","Discharge summary","Prescription","Lab report","Radiology report","Insurance settlement advice","Preauthorization","Other supporting document"];
type SelectedDocument={file:File;evidenceType:string};
/** A first guess at the document type from its file name; the patient can always change it. */
function guessType(name:string){
  const n=name.toLowerCase().replace(/[_\-.]+/g," ");
  const rules:Array<[RegExp,string]>=[
    [/discharge|summary/,"Discharge summary"],[/pharm|chemist|medicine|drug/,"Pharmacy bill"],[/prescri|\brx\b/,"Prescription"],
    [/x ?ray|\bct\b|mri|usg|ultra ?sound|radiolog|scan|sonograph/,"Radiology report"],[/\blab\b|pathology|blood|test report|cbc|lft|kft/,"Lab report"],
    [/settle|claim|tpa|insur/,"Insurance settlement advice"],[/pre ?auth|approval/,"Preauthorization"],[/estimate|quotation/,"Estimate"],
    [/bill|invoice|receipt|itemi[sz]ed|final/,"Itemized bill"],
  ];
  return rules.find(([pattern])=>pattern.test(n))?.[1];
}

export default function NewAuditPage() {
  const router=useRouter();
  const [step,setStep]=useState(0);
  const [type,setType]=useState(types[0]);
  const [files,setFiles]=useState<SelectedDocument[]>([]);
  const [patient,setPatient]=useState("");
  const [hospital,setHospital]=useState("");
  const [city,setCity]=useState("");
  const [treatment,setTreatment]=useState("");
  const [billAmount,setBillAmount]=useState("");
  const [payer,setPayer]=useState("");
  const [policyNumber,setPolicyNumber]=useState("");
  const [stateName,setStateName]=useState("");
  const [admissionDate,setAdmissionDate]=useState("");
  const [dischargeDate,setDischargeDate]=useState("");
  const [paymentStatus,setPaymentStatus]=useState("Not paid yet");
  const submitting=useRef(false);
  const [busy,setBusy]=useState(false);
  // "Submit" appears where "Continue" was; ignore a double-click that would submit before the review is seen.
  const stepChangedAt=useRef(0);
  const today=new Date().toISOString().slice(0,10);
  const [consent,setConsent]=useState(false);
  const [expertReviewConsent,setExpertReviewConsent]=useState(false);
  const [thirdPartyConsent,setThirdPartyConsent]=useState(false);
  const progress=((step+1)/steps.length)*100;
  const consentOptions=[
    {label:API_MODE?"I consent to processing the selected documents for this audit, including automated reading of the bill and records by Google's Gemini AI service.":"I consent to processing the selected documents for this audit.",value:consent,setValue:setConsent,required:true},
    {label:"I consent to a trained analyst reviewing my documents and the automated findings. Without this, no human-reviewed report can be published.",value:expertReviewConsent,setValue:setExpertReviewConsent,required:false},
    {label:"I consent to optional processing by additional named third-party services beyond the document reading above. No additional service is used at present.",value:thirdPartyConsent,setValue:setThirdPartyConsent,required:false},
  ];

  function validateCurrentStep() {
    if(step===1) {
      if(!patient.trim()||!hospital.trim()||!city.trim()||!treatment.trim()) {
        toast.error("Enter the patient, hospital, city and treatment details"); return false;
      }
      const amount=Number(billAmount);
      if(!Number.isFinite(amount)||amount<=0||amount>1e9) { toast.error("Enter a valid bill amount greater than zero"); return false; }
      if(!stateName.trim()) { toast.error("Enter the state"); return false; }
      if(admissionDate&&admissionDate>today) { toast.error("The admission date cannot be in the future"); return false; }
      if(dischargeDate&&dischargeDate>today) { toast.error("The discharge date cannot be in the future"); return false; }
      if(admissionDate&&dischargeDate&&dischargeDate<admissionDate) { toast.error("The discharge date cannot be before the admission date"); return false; }
    }
    if(step===3) {
      if(!files.length) { toast.error("Select at least one source document"); return false; }
      if(!files.some((entry)=>entry.evidenceType==="Itemized bill")) { toast.error("Mark one document as the itemized hospital bill"); return false; }
      const invalid=files.find(({file})=>file.size<=0||file.size>MAX_UPLOAD_MB*1024*1024||!(/\.(pdf|jpe?g|png)$/i.test(file.name)));
      if(invalid) { toast.error(`${invalid.file.name} is not a supported PDF, JPG or PNG up to ${MAX_UPLOAD_MB} MB`); return false; }
    }
    if(step===4&&!consent) { toast.error("Document-processing consent is required"); return false; }
    return true;
  }

  function continueStep() {
    if(!validateCurrentStep())return;
    stepChangedAt.current=Date.now();
    setStep((current)=>Math.min(current+1,steps.length-1));
  }

  async function submit() {
    if(submitting.current||Date.now()-stepChangedAt.current<800)return;
    if(!patient.trim()||!hospital.trim()||!city.trim()||!treatment.trim()) { toast.error("Complete the patient and hospital details");setStep(1);return; }
    if(!Number.isFinite(Number(billAmount))||Number(billAmount)<=0) { toast.error("Enter a valid bill amount");setStep(1);return; }
    if(!files.length||!files.some((entry)=>entry.evidenceType==="Itemized bill")) { toast.error("Add and identify the itemized hospital bill");setStep(3);return; }
    const invalid=files.find(({file})=>file.size<=0||file.size>MAX_UPLOAD_MB*1024*1024||!(/\.(pdf|jpe?g|png)$/i.test(file.name)));
    if(invalid) { toast.error(`${invalid.file.name} is not a supported PDF, JPG or PNG up to ${MAX_UPLOAD_MB} MB`);setStep(3);return; }
    if(!consent) { toast.error("Document-processing consent is required");setStep(4);return; }
    submitting.current=true;setBusy(true);
    const result=await createAuditCase({
      type:type==="Self-pay hospital bill"?"Self-pay":type==="Cashless insurance shortfall"?"Cashless insurance":type==="Reimbursement claim"?"Reimbursement":type==="Interim hospital bill"?"Interim hospital bill":"Rejected claim",
      patient,hospital,city,treatment,billAmount:Math.round(Number(billAmount)*100)/100,
      documents:files.map(({file,evidenceType})=>({name:file.name,mimeType:file.type||"application/octet-stream",sizeBytes:file.size,evidenceType})),
      payer:payer||undefined,policyNumber:policyNumber||undefined,state:stateName,admissionDate:admissionDate||undefined,dischargeDate:dischargeDate||undefined,paymentStatus,
      consents:{documentProcessing:consent,expertReview:expertReviewConsent,thirdPartyProcessing:thirdPartyConsent},
    });
    if(!result.ok){submitting.current=false;setBusy(false);toast.error(result.message);return;}
    analytics.caseSubmitted(result.item.caseType);
    const uploaded=await uploadCaseFiles(result.item.id,files.map(({file})=>file));
    if(!uploaded.ok)toast.error(`Case ${result.item.id} was created, but ${uploaded.failed.join(", ")} did not upload. Upload ${uploaded.failed.length===1?"it":"them"} again from the notice on the case page.`,{duration:15000});
    else toast.success(`Audit case ${result.item.id} created`);
    router.push(`/cases/${result.item.id}`);
  }

  return <div className="mx-auto max-w-5xl">
    <header><p className="text-sm text-[#718079]">New medical bill audit</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Create an audit case</h1></header>
    <div className="mt-6 h-1 rounded-full bg-[#e8efeb]"><div className="h-1 rounded-full bg-[#1e7a5f]" style={{width:`${progress}%`}}/></div>
    <ol className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">{steps.map((label,index)=><li key={label} className={`text-xs ${index<=step?"font-semibold text-[#164d40]":"text-[#98a49f]"}`}><span className={`mr-1 inline-grid h-5 w-5 place-items-center rounded-full ${index<step?"bg-[#1e7a5f] text-white":index===step?"border border-[#1e7a5f] text-[#1e7a5f]":"border border-[#dce7e1]"}`}>{index<step?<Check size={12}/>:index+1}</span>{label}</li>)}</ol>
    <section className="surface mt-7 min-h-[430px] p-5 sm:p-7">
      {step===0?<div><h2 className="font-serif text-2xl text-[#164d40]">What would you like to audit?</h2><div className="mt-5 grid gap-3 sm:grid-cols-2">{types.map((value)=><button key={value} onClick={()=>setType(value)} className={`rounded-xl border p-4 text-left text-sm ${type===value?"border-[#1e7a5f] bg-[#f0f8f4] text-[#164d40]":"border-[#dce7e1] hover:border-[#a7d7c5]"}`}>{value}</button>)}</div></div>:null}
      {step===1?<div><h2 className="font-serif text-2xl text-[#164d40]">Patient and hospital details</h2><div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Patient name<input value={patient} onChange={(event)=>setPatient(event.target.value)} required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Hospital name<input value={hospital} onChange={(event)=>setHospital(event.target.value)} required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Hospital city<input value={city} onChange={(event)=>setCity(event.target.value)} required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">State<input value={stateName} onChange={(event)=>setStateName(event.target.value)} required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Admission date (optional)<input type="date" max={today} value={admissionDate} onChange={(event)=>setAdmissionDate(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Discharge date (optional)<input type="date" max={today} min={admissionDate||undefined} value={dischargeDate} onChange={(event)=>setDischargeDate(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Payment status<select value={paymentStatus} onChange={(event)=>setPaymentStatus(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal">{["Not paid yet","Partly paid","Fully paid","Paid by insurer"].map((option)=><option key={option}>{option}</option>)}</select></label><label className="text-sm font-semibold">Treatment / procedure<input value={treatment} onChange={(event)=>setTreatment(event.target.value)} required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label><label className="text-sm font-semibold">Bill amount (INR)<input value={billAmount} onChange={(event)=>setBillAmount(event.target.value)} type="number" min="1" step="any" required className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label></div></div>:null}
      {step===2?<div><h2 className="font-serif text-2xl text-[#164d40]">Insurance details</h2>{type==="Self-pay hospital bill"?<p className="mt-5 rounded-xl bg-[#f0f8f4] p-5 text-sm text-[#65756f]">No insurance details are needed for a self-pay hospital bill.</p>:<div className="mt-5 grid gap-4 sm:grid-cols-2"><label className="text-sm font-semibold">Payer / insurance company<input value={payer} onChange={(event)=>setPayer(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal" placeholder="Not recorded"/></label><label className="text-sm font-semibold">Policy number (optional)<input value={policyNumber} onChange={(event)=>setPolicyNumber(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#dce7e1] px-3 font-normal"/></label></div>}</div>:null}
      {step===3?<div><h2 className="font-serif text-2xl text-[#164d40]">Select source documents</h2><p className="mt-2 text-sm text-[#65756f]">{API_MODE?`Files are stored securely and shown only to you and the Daavios review team. PDF, JPG or PNG, up to ${MAX_UPLOAD_MB} MB each.`:"This local preview stores only the file name, type and size. File contents are not uploaded or kept."}</p><label className="mt-5 grid h-36 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-[#b7cec3] bg-[#f8fbf9] text-center hover:border-[#1e7a5f]"><span><UploadCloud className="mx-auto text-[#1e7a5f]"/><span className="mt-2 block text-sm font-semibold">Choose PDF, JPG or PNG</span><span className="mt-1 block text-xs text-[#718079]">Maximum {MAX_UPLOAD_MB} MB per file</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple className="sr-only" onChange={(event)=>{const selected=Array.from(event.target.files??[]);setFiles((current)=>{const additions=selected.filter((file)=>!current.some((existing)=>existing.file.name===file.name&&existing.file.size===file.size));return [...current,...additions.map((file)=>({file,evidenceType:guessType(file.name)??(current.length===0&&additions[0]===file&&!additions.some((other)=>guessType(other.name)==="Itemized bill")?"Itemized bill":"Other supporting document")}))];});event.target.value="";}}/></span></label>{files.length?<div className="mt-4 space-y-2">{files.map(({file,evidenceType},index)=><div key={`${file.name}-${file.size}-${index}`} className="grid gap-3 rounded-xl border border-[#e8efeb] p-3 text-sm sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-center"><div className="flex min-w-0 items-center gap-3"><FileText size={18} className="shrink-0 text-[#1e7a5f]"/><div className="min-w-0"><p className="truncate font-medium">{file.name}</p><p className={`mt-1 text-xs ${file.size>MAX_UPLOAD_MB*1024*1024?"font-semibold text-[#b42318]":"text-[#718079]"}`}>{`${(file.size/1024/1024).toFixed(2)} MB${file.size>MAX_UPLOAD_MB*1024*1024?` · larger than ${MAX_UPLOAD_MB} MB, remove it or choose a smaller copy`:" · uploaded when you submit"}`}</p></div></div><select value={evidenceType} onChange={(event)=>setFiles((current)=>current.map((entry,fileIndex)=>fileIndex===index?{...entry,evidenceType:event.target.value}:entry))} aria-label={`Document type for ${file.name}`} className="h-10 rounded-lg border border-[#dce7e1] bg-white px-2 text-xs">{documentTypes.map((documentType)=><option key={documentType}>{documentType}</option>)}</select><button type="button" onClick={()=>setFiles((current)=>current.filter((_,fileIndex)=>fileIndex!==index))} aria-label={`Remove ${file.name}`} className="justify-self-end text-[#718079] hover:text-[#b56555]"><X size={16}/></button></div>)}</div>:<p className="mt-4 text-sm text-[#718079]">No source files selected.</p>}<p className="mt-3 text-xs text-[#80611f]">Check the document type for each file. At least one must be the itemized bill.{API_MODE?"":" In this local preview files are not uploaded to a server."}</p></div>:null}
      {step===4?<div><h2 className="font-serif text-2xl text-[#164d40]">Consent and confirmation</h2><div className="mt-4 rounded-xl bg-[#f0f8f4] p-4 text-sm leading-6 text-[#65756f]"><p className="font-semibold text-[#164d40]">How your documents are used</p><ul className="mt-1 list-disc pl-5"><li>Your bills and records are used only to audit this case and prepare its report.</li><li>Only you, anyone you choose to share the case with, and the Daavios review team can see them. Every view and download is logged.</li><li>Nothing is sent to a hospital or insurer by Daavios. You decide whether to send any letter.</li><li>You can withdraw optional consents later in Settings. Read the <a href="/privacy" className="font-semibold text-[#1e7a5f] underline">privacy notice</a> for details.</li></ul></div><div className="mt-5 space-y-4">{consentOptions.map((option)=><label key={option.label} className="flex gap-3 rounded-xl border border-[#e8efeb] p-4 text-sm"><input type="checkbox" checked={option.value} onChange={(event)=>option.setValue(event.target.checked)}/><span>{option.label}{option.required?<b className="ml-1 text-[#b56555]">Required</b>:null}</span></label>)}</div></div>:null}
      {step===5?<div><h2 className="font-serif text-2xl text-[#164d40]">Review your case</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{[["Audit type",type],["State",stateName||"Missing"],["Patient",patient||"Missing"],["Hospital",hospital||"Missing"],["Treatment",treatment||"Missing"],["Bill amount",billAmount?`₹${(Math.round(Number(billAmount)*100)/100).toLocaleString("en-IN")}`:"Missing"],["Document processing consent",consent?"Confirmed":"Required"],["Expert review consent",expertReviewConsent?"Confirmed":"Not granted"],["Third-party consent",thirdPartyConsent?"Confirmed":"Not granted"]].map(([label,value])=><div key={label} className="rounded-xl bg-[#f0f8f4] p-4"><p className="text-xs text-[#718079]">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div><div className="mt-4 rounded-xl bg-[#f0f8f4] p-4"><p className="text-xs text-[#718079]">Source documents ({files.length})</p>{files.length?<ul className="mt-2 space-y-1">{files.map(({file,evidenceType},index)=><li key={`${file.name}-${index}`} className="flex flex-wrap justify-between gap-2 text-sm"><span className="font-semibold">{file.name}</span><span className="text-[#65756f]">{evidenceType}</span></li>)}</ul>:<p className="mt-1 font-semibold">Required</p>}</div></div>:null}
    </section>
    <div className="mt-5 flex justify-between"><button disabled={step===0} onClick={()=>setStep((current)=>current-1)} className="h-11 rounded-xl border border-[#dce7e1] px-5 text-sm font-semibold disabled:opacity-40">Back</button>{step<steps.length-1?<button onClick={continueStep} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white">Continue</button>:<button onClick={submit} disabled={busy} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white disabled:cursor-wait disabled:opacity-60">{busy?"Uploading your files…":"Submit audit"}</button>}</div>
  </div>;
}
