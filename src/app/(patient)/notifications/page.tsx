"use client";
import Link from "next/link";
import { AlertCircle, CheckCircle2, FileCheck2 } from "lucide-react";
import { toast } from "sonner";
import { useNotifications, markNotificationRead, markAllNotificationsRead, useSession } from "@/lib/services";

export default function NotificationsPage() {
  const session=useSession();
  const items=useNotifications(session?.userId??"user-ananya");
  return <div className="mx-auto max-w-3xl"><header className="flex items-end justify-between"><div><p className="text-sm text-[#718079]">Updates for your cases</p><h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">Notifications</h1></div><button onClick={async ()=>{await markAllNotificationsRead(session?.userId??"user-ananya");toast.success("All notifications marked as read")}} className="text-sm font-semibold text-[#1e7a5f]">Mark all as read</button></header><div className="surface mt-6 divide-y divide-[#edf2f0]">{items.map((notification,index)=><Link href={`/cases/${notification.caseId}`} key={notification.id} onClick={()=>markNotificationRead(notification.id)} className={`flex w-full gap-4 p-5 text-left ${notification.unread?"bg-[#fbfdfc]":"opacity-65"}`}><span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#edf7f2] text-[#1e7a5f]">{index===0?<AlertCircle size={18}/>:index===1?<FileCheck2 size={18}/>:<CheckCircle2 size={18}/>}</span><span className="flex-1"><span className="block text-sm font-semibold">{notification.title}</span><span className="mt-1 block text-sm text-[#65756f]">{notification.text}</span><span className="mt-2 block text-xs text-[#98a49f]">{notification.date}</span></span>{notification.unread?<span className="mt-2 h-2 w-2 rounded-full bg-[#e9b45f]"/>:null}</Link>)}</div></div>;
}
