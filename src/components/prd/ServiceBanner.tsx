"use client";
// The administrator's service notice, shown at the top of every signed-in page.
import { useStore } from "@/lib/store";

export function ServiceBanner() {
  const notice = useStore().serviceNotice;
  if (!notice) return null;
  const tone = notice.level === "outage" ? "bg-[#fbe9e5] text-[#9c4a3b] border-[#f0c6bd]" : notice.level === "warning" ? "bg-[#fff4d8] text-[#80611f] border-[#e9d4a7]" : "bg-[#edf7f2] text-[#164d40] border-[#cfe5da]";
  return <div role={notice.level === "outage" ? "alert" : "status"} className={`border-b px-4 py-2 text-center text-sm font-medium ${tone}`}>{notice.message}</div>;
}
