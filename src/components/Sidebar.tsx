"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSession } from "@/lib/session";
import { API_MODE, endSession } from "@/lib/remote";
import { Bell, FileText, LayoutDashboard, Settings, ShieldCheck, Upload, WalletCards, Menu, X, ChevronLeft } from "lucide-react";
import { useState } from "react";
import { InstallApp } from "@/components/pwa/InstallApp";
import { RoleSwitcher } from "@/components/RoleSwitcher";
import { useNotifications } from "@/lib/services";

const nav = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/cases", label: "My Cases", icon: ShieldCheck },
  { href: "/new-audit", label: "New Audit", icon: Upload },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/reports", label: "Reports", icon: WalletCards },
  { href: "/notifications", label: "Notifications", icon: Bell },
  { href: "/settings", label: "Profile & Settings", icon: Settings },
];

export function Sidebar() {
  const session = useSession();
  const router = useRouter();
  const notifications = useNotifications(session?.userId ?? "user-ananya");
  const initials = (session?.name ?? "Patient").split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
  const unreadCount = notifications.filter((item)=>item.unread).length;
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const content = (
    <>
      <Link href="/" className="flex items-center gap-3 px-3 py-2" aria-label="Daavios home page">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#164d40] text-lg font-bold text-white">D</span>
        {!collapsed && <span className="font-serif text-xl font-bold text-[#164d40]">Daavios</span>}
      </Link>
      <nav className="mt-8 space-y-1">
        {nav.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              title={collapsed ? item.label : undefined}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-3 text-sm ${active ? "bg-[#164d40] text-white" : "text-[#52635d] hover:bg-white/70 hover:text-[#164d40]"}`}
            >
              <Icon size={18} />
              {!collapsed && <span className="flex-1">{item.label}</span>}
              {!collapsed && item.href === "/notifications" && unreadCount > 0 ? <span className="rounded-full bg-[#e9b45f] px-2 py-0.5 text-xs text-[#26352f]">{unreadCount}</span> : null}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto border-t border-[#dce7e1] pt-5">
        <RoleSwitcher collapsed={collapsed} />
        {!collapsed ? <div className="mb-3"><InstallApp /></div> : null}
        <button type="button" onClick={async () => { await endSession(); router.push("/login"); }} className="mb-3 block rounded-xl border border-[#dce7e1] px-3 py-2 text-center text-xs font-semibold text-[#1e7a5f]">Sign out</button>
        <Link href="/settings" className="flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-white/70">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#e9b45f]/30 text-sm font-bold text-[#164d40]">{initials}</span>
          {!collapsed && <div><p className="text-sm font-semibold">{session?.name ?? "Patient"}</p><p className="text-xs text-[#718079]">{API_MODE ? "Patient account" : "Demo account"}</p></div>}
        </Link>
      </div>
    </>
  );

  return (
    <>
      <button className="fixed left-4 top-4 z-50 grid h-10 w-10 place-items-center rounded-xl border border-[#dce7e1] bg-white md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={20} /></button>
      <aside className={`fixed inset-y-0 left-0 z-40 hidden flex-col bg-[#edf7f2] px-3 py-5 md:flex ${collapsed ? "w-20" : "w-64"} transition-[width]`}>
        {content}
        <button onClick={() => setCollapsed(!collapsed)} className="absolute -right-3 top-20 grid h-7 w-7 place-items-center rounded-full border border-[#dce7e1] bg-white text-[#718079]" aria-label="Collapse sidebar"><ChevronLeft size={14} className={collapsed ? "rotate-180" : ""} /></button>
      </aside>
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 md:hidden">
          <button className="absolute inset-0 bg-[#26352f]/30" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />
          <aside className="relative flex h-full w-72 flex-col bg-[#edf7f2] px-3 py-5">
            <button className="absolute right-3 top-5" onClick={() => setMobileOpen(false)} aria-label="Close"><X size={20} /></button>
            {content}
          </aside>
        </div>
      ) : null}
    </>
  );
}
