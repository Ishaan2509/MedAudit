"use client";
// /admin/blog and /admin/site belong to website administrators; every other /admin page belongs to staff. The API enforces the same.
import { usePathname } from "next/navigation";
import { RequireRole } from "@/components/RequireRole";

export function AdminArea({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <RequireRole role={/^\/admin\/(blog|site)(\/|$)/.test(pathname) ? "admin" : "staff"}>{children}</RequireRole>;
}
