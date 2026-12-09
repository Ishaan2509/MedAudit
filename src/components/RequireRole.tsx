"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { useSession } from "@/lib/session";
import { API_MODE, useOnboarding } from "@/lib/remote";

/** Client-side demo guard: sends signed-out visitors to /login and blocks the wrong area. Not a security control. */
export function RequireRole({ role, children }: { role: "patient" | "staff"; children: React.ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const onboarding = useOnboarding();
  const unfinished = API_MODE && role === "patient" && session?.role === "patient" && !!onboarding && (onboarding.language || onboarding.password);
  useEffect(() => {
    if (!session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (unfinished) router.replace(`/welcome?next=${encodeURIComponent(pathname)}`);
  }, [session, unfinished, router, pathname]);
  if (unfinished) return <p className="p-8 text-sm text-[#6b7f76]" role="status">Setting up your account…</p>;
  if (!session) return <p className="p-8 text-sm text-[#6b7f76]" role="status">Redirecting to sign in…</p>;
  if (session.role !== role) {
    return (
      <div className="mx-auto mt-24 max-w-md rounded-2xl border border-[#e7ded3] bg-white p-6 text-center" role="alert">
        <h1 className="text-lg font-semibold">This area is for {role === "staff" ? "internal staff" : "patients"}</h1>
        <p className="mt-2 text-sm text-[#6b7f76]">You are signed in as {session.name}. Sign in with the right demo account to continue.</p>
        <Link href="/login" className="mt-4 inline-block rounded-full bg-[#2f6f57] px-4 py-2 text-sm font-semibold text-white">Go to sign in</Link>
      </div>
    );
  }
  return <>{children}</>;
}
