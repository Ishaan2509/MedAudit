"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { homeFor, useSession, type Role } from "@/lib/session";
import { API_MODE, useOnboarding } from "@/lib/remote";

/** Client-side guard: sends signed-out visitors to /login and blocks the wrong area. Not a security control. */
export function RequireRole({ role, children }: { role: Role; children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const onboarding = useOnboarding();
  const unfinished = API_MODE && role === "patient" && session?.role === "patient" && !!onboarding && (onboarding.language || onboarding.password);
  // Each account has one home: a staff member opening a patient page (or the reverse) is taken to their own dashboard.
  const home = homeFor(session?.role);
  const wrongArea = !!session && session.role !== role;
  useEffect(() => {
    if (!session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (unfinished) router.replace(`/welcome?next=${encodeURIComponent(pathname)}`);
    else if (wrongArea) router.replace(home);
  }, [session, unfinished, wrongArea, home, router, pathname]);
  if (unfinished) return <p className="p-8 text-sm text-[#6b7f76]" role="status">Setting up your account…</p>;
  if (!session) return <p className="p-8 text-sm text-[#6b7f76]" role="status">Redirecting to sign in…</p>;
  if (wrongArea) {
    return (
      <div className="mx-auto mt-24 max-w-md rounded-2xl border border-[#e7ded3] bg-white p-6 text-center" role="status">
        <h1 className="text-lg font-semibold">Taking you to your dashboard…</h1>
        <p className="mt-2 text-sm text-[#6b7f76]">This page is for {role === "staff" ? "MedAudit staff" : role === "admin" ? "blog administrators" : "patients"}, and you are signed in as {session.name}.</p>
        <Link href={home} className="mt-4 inline-block rounded-full bg-[#2f6f57] px-4 py-2 text-sm font-semibold text-white">Open my dashboard</Link>
      </div>
    );
  }
  return <>{children}</>;
}
