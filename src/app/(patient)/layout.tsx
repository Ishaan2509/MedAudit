import type { Metadata } from "next";
import { Sidebar } from "@/components/Sidebar";
import { Suspense } from "react";
import { RequireRole } from "@/components/RequireRole";
import { ServiceBanner } from "@/components/prd/ServiceBanner";

// Signed-in pages never belong in search results.
export const metadata: Metadata = { robots: { index: false, follow: false } };

export default function PatientLayout({ children }: { children: React.ReactNode }) {
  return (
    <RequireRole role="patient"><div className="min-h-screen bg-[#fffbf7]">
      <Suspense fallback={<aside className="fixed inset-y-0 left-0 hidden w-64 bg-[#edf7f2] md:block" />}>
        <Sidebar />
      </Suspense>
      <main className="min-h-screen px-4 pb-10 pt-16 md:ml-64 md:px-8 md:pt-7" id="patient-main">
        <div className="-mx-4 -mt-2 mb-4 md:-mx-8"><ServiceBanner/></div>
        {children}
      </main>
    </div></RequireRole>
  );
}
