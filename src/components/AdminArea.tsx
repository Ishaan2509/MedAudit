"use client";
// /admin/blog belongs to the blog administrator; every other /admin page belongs to staff. The API enforces the same.
import { usePathname } from "next/navigation";
import { RequireRole } from "@/components/RequireRole";

export function AdminArea({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <RequireRole role={pathname === "/admin/blog" || pathname.startsWith("/admin/blog/") ? "admin" : "staff"}>{children}</RequireRole>;
}
