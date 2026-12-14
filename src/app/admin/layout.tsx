import type { Metadata } from "next";
import { AdminSidebar } from "@/components/AdminSidebar";
import { Suspense } from "react";
import { AdminArea } from "@/components/AdminArea";
import { ServiceBanner } from "@/components/prd/ServiceBanner";
// Signed-in pages never belong in search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function AdminLayout({children}:{children:React.ReactNode}){return <AdminArea><div className="min-h-screen bg-[#fffbf7]"><Suspense fallback={<aside className="fixed inset-y-0 left-0 hidden w-60 bg-[#edf7f2] md:block"/>}><AdminSidebar/></Suspense><main className="min-h-screen px-4 pb-10 pt-16 md:ml-60 md:px-8 md:pt-7"><div className="-mx-4 -mt-2 mb-4 md:-mx-8"><ServiceBanner/></div>{children}</main></div></AdminArea>}
