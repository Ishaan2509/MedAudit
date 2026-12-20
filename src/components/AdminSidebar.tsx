"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { endSession } from "@/lib/remote";
import { InstallApp } from "@/components/pwa/InstallApp";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { LayoutDashboard, BriefcaseMedical, Database, Users, ScrollText, Menu, X, ClipboardCheck, AlertTriangle, UserCheck, MessageSquareWarning, Landmark, BarChart3, Newspaper, Globe, Briefcase, Inbox, FileUser, Images, ShieldCheck } from "lucide-react";
import { adminMay, type Permission } from "@/lib/cms/schema";
import { useState } from "react";
import { STAFF_ROLE_LABELS } from "@/lib/engine/prd-types";

const nav=[
["/admin/dashboard","Dashboard",LayoutDashboard],
["/admin/intake","Intake queue",ClipboardCheck],
["/admin/cases","Case management",BriefcaseMedical],
["/admin/my-assignments","My assignments",UserCheck],
["/admin/escalations","Escalations",AlertTriangle],
["/admin/feedback","Feedback",MessageSquareWarning],
["/admin/reference-data","Reference data",Database],
["/admin/governance","Governance",Landmark],
["/admin/metrics","Metrics",BarChart3],
["/admin/users","Users",Users],
["/admin/audit-logs","Audit logs",ScrollText]
] as const;
// Website administrators see the website screens their role allows; staff see everything else.
const adminNav:ReadonlyArray<readonly [string,string,typeof Globe,Permission|null]>=[
["/admin/site","Website",Globe,null],
["/admin/blog","Blog management",Newspaper,"blog"],
["/admin/site/lists/jobs","Job openings",Briefcase,"careers"],
["/admin/site/applications","Applications",FileUser,"careers"],
["/admin/site/enquiries","Enquiries",Inbox,"enquiries"],
["/admin/site/media","Media",Images,"media"],
["/admin/site/access","Admin access",ShieldCheck,"team"]
];

export function AdminSidebar(){
 const pathname=usePathname(); const [open,setOpen]=useState(false); const session=useSession(); const router=useRouter();
 const isAdmin=session?.role==="admin"; const items=isAdmin?adminNav.filter(([,,,permission])=>!permission||adminMay(session?.adminRole,permission)):nav;
 const content=<><Link href="/" className="flex items-center gap-3 px-3 py-2" aria-label="Daavios home page"><span className="grid h-10 w-10 place-items-center rounded-xl bg-[#164d40] text-lg font-bold text-white">D</span><span><b className="block text-sm">Daavios</b><span className="block text-xs text-[#718079]">{isAdmin?"Website administration":"Internal operations"}</span></span></Link><nav className="mt-8 space-y-1">{items.map(([href,label,Icon])=>{// The overview stays highlighted on its page editors, but not on the screens that have their own entry.
 const active=pathname===href||(pathname.startsWith(href+"/")&&!items.some(([other])=>other!==href&&other.startsWith(href+"/")&&pathname.startsWith(other)));return <Link key={href} href={href} className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${active?"bg-[#164d40] text-white":"text-[#52635d] hover:bg-white/70"}`}><Icon size={18}/>{label}</Link>})}</nav><div className="mt-auto border-t border-[#dce7e1] pt-5"><RoleSwitcher/><div className="mb-3"><InstallApp/></div><button type="button" onClick={async ()=>{await endSession();router.push("/login");}} className="mb-3 block rounded-xl border border-[#dce7e1] px-3 py-2 text-center text-xs font-semibold text-[#1e7a5f]">Sign out</button><div className="flex items-center gap-3 px-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-[#e8efeb] text-xs font-bold">{(session?.name??"Staff").replace("Dr. ","").split(" ").map((part)=>part[0]).join("").slice(0,2).toUpperCase()}</span><div><p className="text-sm font-semibold">{session?.name??"Staff"}</p><p className="text-xs text-[#718079]">{isAdmin?"Admin":session?.staffRole?STAFF_ROLE_LABELS[session.staffRole]:"Staff"}</p></div></div></div></>;
 return <><button onClick={()=>setOpen(true)} className="fixed left-4 top-4 z-50 grid h-10 w-10 place-items-center rounded-xl border bg-white md:hidden"><Menu size={20}/></button><aside className="fixed inset-y-0 left-0 hidden w-60 flex-col bg-[#edf7f2] px-3 py-5 md:flex">{content}</aside>{open?<div className="fixed inset-0 z-50 md:hidden"><button className="absolute inset-0 bg-[#26352f]/30" onClick={()=>setOpen(false)}><X size={20}/></button><aside className="relative flex h-full w-72 flex-col bg-[#edf7f2] px-3 py-5"><button className="absolute right-3 top-5" onClick={()=>setOpen(false)}><X size={20}/></button>{content}</aside></div>:null}</>;
}
