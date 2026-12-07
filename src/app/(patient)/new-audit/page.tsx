"use client";
import { API_MODE } from "@/lib/remote";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, FileText, UploadCloud, X } from "lucide-react";
import { toast } from "sonner";
import { createAuditCase } from "@/lib/services";
import { uploadCaseFiles } from "@/lib/remote";

const steps=["Audit type","Hospital details","Insurance","Documents","Consent","Review"];
const types=[
  "Self-pay hospital bill","Cashless insurance shortfall","Reimbursement claim",
  "Rejected or partially settled claim","Interim hospital bill",
];
const documentTypes=["Itemized bill","Estimate","Pharmacy bill","Discharge summary","Prescription","Lab report","Radiology report","Insurance settlement advice","Preauthorization","Other supporting document"];
type SelectedDocument={file:File;evidenceType:string};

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
  const today=new Date().toISOString().slice(0,10);
  const [consent,setConsent]=useState(false);
  const [expertReviewConsent,setExpertReviewConsent]=useState(false);
  const [thirdPartyConsent,setThirdPartyConsent]=useState(false);
  const progress=((step+1)/steps.length)*100;
  const consentOptions=[
    {label:"I consent to processing the selected documents for this audit.",value:consent,setValue:setConsent,required:true},
    {label:"I consent to a trained analyst reviewing my documents and the automated findings. Without this, no human-reviewed report can be published.",value:expertReviewConsent,setValue:setExpertReviewConsent,required:false},
    {label:"I consent to optional processing by a named third-party service (none is used in this demo).",value:thirdPartyConsent,setValue:setThirdPartyConsent,required:false},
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
      const invalid=files.find(({file})=>file.size<=0||file.size>20*1024*1024||!(/\.(pdf|jpe?g|png)$/i.test(file.name)));
      if(invalid) { toast.error(`${invalid.file.name} is not a supported PDF, JPG or PNG up to 20 MB`); return false; }
    }
    if(step===4&&!consent) { toast.error("Document-processing consent is required"); return false; }
    return true;
  }

  function continueStep() {
    if(!validateCurrentStep())return;
    setStep((current)=>Math.min(current+1,steps.length-1));
  }

  async function submit() {
    if(submitting.current)return;
    if(!patient.trim()||!hospital.trim()||!city.trim()||!treatment.trim()) { toast.error("Complete the patient and hospital details");setStep(1);return; }
    if(!Number.isFinite(Number(billAmount))||Number(billAmount)<=0) { toast.error("Enter a valid bill amount");setStep(1);return; }
    if(!files.length||!files.some((entry)=>entry.evidenceType==="Itemized bill")) { toast.error("Add and identify the itemized hospital bill");setStep(3);return; }
    const invalid=files.find(({file})=>file.size<=0||file.size>20*1024*1024||!(/\.(pdf|jpe?g|png)$/i.test(file.name)));
    if(invalid) { toast.error(`${invalid.file.name} is not a supported PDF, JPG or PNG up to 20 MB`);setStep(3);return; }
    if(!consent) { toast.error("Document-processing consent is required");setStep(4);return; }
    submitting.current=true;
    const result=await createAuditCase({
      type:type==="Self-pay hospital bill"?"Self-pay":type==="Cashless insurance shortfall"?"Cashless insurance":type==="Reimbursement claim"?"Reimbursement":type==="Interim hospital bill"?"Interim hospital bill":"Rejected claim",
      patient,hospital,city,treatment,billAmount:Math.round(Number(billAmount)*100)/100,
      documents:files.map(({file,evidenceType})=>({name:file.name,mimeType:file.type||"application/octet-stream",sizeBytes:file.size,evidenceType})),
      payer:payer||undefined,policyNumber:policyNumber||undefined,state:stateName,admissionDate:admissionDate||undefined,dischargeDate:dischargeDate||undefined,paymentStatus,
      consents:{documentProcessing:consent,expertReview:expertReviewConsent,thirdPartyProcessing:thirdPartyConsent},
    });
    if(!result.ok){submitting.current=false;toast.error(result.message);return;}
    const uploaded=await uploadCaseFiles(result.item.id,files.map(({file})=>file));
    if(!uploaded.ok)toast.warning(`Case created, but these files did not upload: ${uploaded.failed.join(", ")}. Add them again from the case's Documents tab.`);
    toast.success(`Audit case ${result.item.id} created`);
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
      {step===3?<div><h2 className="font-serif text-2xl text-[#164d40]">Select source documents</h2><p className="mt-2 text-sm text-[#65756f]">{API_MODE?"Files are stored securely and shown only to you and the MedAudit review team. PDF, JPG or PNG, up to 4 MB each.":"This demo stores only the file name, type and size. File contents are not uploaded or retained."}</p><label className="mt-5 grid h-36 cursor-pointer place-items-center rounded-xl border-2 border-dashed border-[#b7cec3] bg-[#f8fbf9] text-center hover:border-[#1e7a5f]"><span><UploadCloud className="mx-auto text-[#1e7a5f]"/><span className="mt-2 block text-sm font-semibold">Choose PDF, JPG or PNG</span><span className="mt-1 block text-xs text-[#718079]">Maximum 20 MB per file</span><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple className="sr-only" onChange={(event)=>{const selected=Array.from(event.target.files??[]);setFiles((current)=>{const additions=selected.filter((file)=>!current.some((existing)=>existing.file.name===file.name&&existing.file.size===file.size));return [...current,...additions.map((file)=>({file,evidenceType:current.length===0&&additions[0]===file?"Itemized bill":"Other supporting document"}))];});event.target.value="";}}/></span></label>{files.length?<div className="mt-4 space-y-2">{files.map(({file,evidenceType},index)=><div key={`${file.name}-${file.size}-${index}`} className="grid gap-3 rounded-xl border border-[#e8efeb] p-3 text-sm sm:grid-cols-[minmax(0,1fr)_220px_auto] sm:items-center"><div className="flex min-w-0 items-center gap-3"><FileText size={18} className="shrink-0 text-[#1e7a5f]"/><div className="min-w-0"><p className="truncate font-medium">{file.name}</p><p className="mt-1 text-xs text-[#718079]">{(file.size/1024/1024).toFixed(2)} MB · selected only</p></div></div><select value={evidenceType} onChange={(event)=>setFiles((current)=>current.map((entry,fileIndex)=>fileIndex===index?{...entry,evidenceType:event.target.value}:entry))} aria-label={`Document type for ${file.name}`} className="h-10 rounded-lg border border-[#dce7e1] bg-white px-2 text-xs">{documentTypes.map((documentType)=><option key={documentType}>{documentType}</option>)}</select><button type="button" onClick={()=>setFiles((current)=>current.filter((_,fileIndex)=>fileIndex!==index))} aria-label={`Remove ${file.name}`} className="justify-self-end text-[#718079] hover:text-[#b56555]"><X size={16}/></button></div>)}</div>:<p className="mt-4 text-sm text-[#718079]">No source files selected.</p>}<p className="mt-3 text-xs text-[#80611f]">At least one file must be labelled as the itemized bill. Files are not uploaded to a server in this frontend demo.</p></div>:null}
      {step===4?<div><h2 className="font-serif text-2xl text-[#164d40]">Consent and confirmation</h2><div className="mt-4 rounded-xl bg-[#f0f8f4] p-4 text-sm leading-6 text-[#65756f]"><p className="font-semibold text-[#164d40]">How your documents are used</p><ul className="mt-1 list-disc pl-5"><li>Your bills and records are used only to audit this case and prepare its report.</li><li>Only you, anyone you choose to share the case with, and the MedAudit review team can see them. Every view and download is logged.</li><li>Nothing is sent to a hospital or insurer by MedAudit. You decide whether to send any letter.</li><li>You can withdraw optional consents later in Settings. Read the <a href="/privacy" className="font-semibold text-[#1e7a5f] underline">privacy notice</a> for details.</li></ul></div><div className="mt-5 space-y-4">{consentOptions.map((option)=><label key={option.label} className="flex gap-3 rounded-xl border border-[#e8efeb] p-4 text-sm"><input type="checkbox" checked={option.value} onChange={(event)=>option.setValue(event.target.checked)}/><span>{option.label}{option.required?<b className="ml-1 text-[#b56555]">Required</b>:null}</span></label>)}</div></div>:null}
      {step===5?<div><h2 className="font-serif text-2xl text-[#164d40]">Review your case</h2><div className="mt-5 grid gap-4 sm:grid-cols-2">{[["Audit type",type],["State",stateName||"Missing"],["Patient",patient||"Missing"],["Hospital",hospital||"Missing"],["Treatment",treatment||"Missing"],["Bill amount",billAmount?`₹${(Math.round(Number(billAmount)*100)/100).toLocaleString("en-IN")}`:"Missing"],["Source documents",`${files.length} selected`], ["Itemized bill",files.find((entry)=>entry.evidenceType==="Itemized bill")?.file.name??"Required"],["Document processing consent",consent?"Confirmed":"Required"],["Expert review consent",expertReviewConsent?"Confirmed":"Not granted"],["Third-party consent",thirdPartyConsent?"Confirmed":"Not granted"]].map(([label,value])=><div key={label} className="rounded-xl bg-[#f0f8f4] p-4"><p className="text-xs text-[#718079]">{label}</p><p className="mt-1 font-semibold">{value}</p></div>)}</div></div>:null}
    </section>
    <div className="mt-5 flex justify-between"><button disabled={step===0} onClick={()=>setStep((current)=>current-1)} className="h-11 rounded-xl border border-[#dce7e1] px-5 text-sm font-semibold disabled:opacity-40">Back</button>{step<steps.length-1?<button onClick={continueStep} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white">Continue</button>:<button onClick={submit} className="h-11 rounded-xl bg-[#1e7a5f] px-5 text-sm font-semibold text-white">Submit audit</button>}</div>
  </div>;
}
