import { AdminSidebar } from "@/components/AdminSidebar";
import { Suspense } from "react";
import { RequireRole } from "@/components/RequireRole";
export default function AdminLayout({children}:{children:React.ReactNode}){return <RequireRole role="staff"><div className="min-h-screen bg-[#fffbf7]"><Suspense fallback={<aside className="fixed inset-y-0 left-0 hidden w-60 bg-[#edf7f2] md:block"/>}><AdminSidebar/></Suspense><main className="min-h-screen px-4 pb-10 pt-16 md:ml-60 md:px-8 md:pt-7">{children}</main></div></RequireRole>}
