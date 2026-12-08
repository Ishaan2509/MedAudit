"use client";
import { useEffect, useState } from "react";
import { API_MODE, listAccounts, type AccountSummary } from "@/lib/remote";
import { Search } from "lucide-react";
import { toast } from "sonner";

export default function AdminUsers(){
 const [query,setQuery]=useState("");
 // API mode lists the real accounts (numbers masked); the browser demo keeps its sample rows.
 const [accounts,setAccounts]=useState<AccountSummary[]|null>(null);
 useEffect(()=>{if(API_MODE)void listAccounts().then((list)=>setAccounts(list??[]));},[]);
 const demoUsers=[["Ananya Sharma","an•••@example.com","Active","4","Patient","18 Sep 2026"],["Vikram Sharma","vi•••@example.com","Active","2","Patient","03 Oct 2026"],["Rohan Sharma","ro•••@example.com","Restricted","1","Caregiver","12 Oct 2026"],["Kavya Mehra","kavya@medaudit.in","Active","—","Analyst","02 Jan 2026"]];
 const users=API_MODE?(accounts??[]).map((account)=>[account.name,account.emailHint,account.locked?"Locked (too many attempts)":"Active",String(account.cases)+(account.sharedCases?` (+${account.sharedCases} shared)`:""),`${account.role==="staff"?"Staff":"Patient"} · ${account.signIn}`,account.createdAt?new Date(account.createdAt).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}):"—",account.id]):demoUsers;
 const filtered=users.filter(u=>u.join(" ").toLowerCase().includes(query.toLowerCase()));
 return <div className="mx-auto max-w-[1440px]"><header><p className="text-sm text-[#718079]">Accounts and permissions</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">User management</h1></header><div className="surface mt-6 overflow-hidden"><div className="border-b border-[#e8efeb] p-4"><label className="flex h-10 items-center gap-2 rounded-xl border border-[#dce7e1] px-3"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} className="w-full outline-none text-sm" placeholder="Search users"/></label></div><table className="w-full text-left text-sm"><thead className="bg-[#fafcfb] text-xs text-[#718079]"><tr><th className="px-5 py-3">User</th><th className="px-5 py-3">Contact</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Cases</th><th className="px-5 py-3">Role</th><th className="px-5 py-3">Registered</th></tr></thead><tbody>{filtered.map(u=><tr key={u[6]??u[0]} className="border-t border-[#edf2f0]"><td className="px-5 py-4">{API_MODE?<span className="font-semibold">{u[0]}</span>:<button onClick={()=>toast.info(`Opened ${u[0]} details`)} className="font-semibold text-[#1e7a5f]">{u[0]}</button>}</td><td className="px-5 py-4">{u[1]}</td><td className="px-5 py-4">{u[2]}</td><td className="px-5 py-4">{u[3]}</td><td className="px-5 py-4">{u[4]}</td><td className="px-5 py-4">{u[5]}</td></tr>)}</tbody></table></div></div>;
}
