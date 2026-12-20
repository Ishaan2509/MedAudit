"use client";
// The header's account buttons: "Login" and "Get Started" for visitors, or a "Dashboard" button with the person's
// initials for someone who is already signed in.
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useEffect } from "react";
import { homeFor, useSession } from "@/lib/session";
import { restoreSessionQuietly } from "@/lib/remote";
import { ROUTES } from "./site";

export const initialsOf = (name: string) =>
  name.replace(/^(dr|mr|mrs|ms)\.?\s+/i, "").split(/\s+/).filter(Boolean).map((part) => part[0]).join("").slice(0, 2).toUpperCase() || "?";

function Avatar({ name, size }: { name: string; size: number }) {
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#1e7a5f] to-[#164d40] text-xs font-bold tracking-wide text-white">
      {initialsOf(name)}
    </span>
  );
}

export function AccountLinks({ variant, onNavigate }: { variant: "desktop" | "mobile"; onNavigate?: () => void }) {
  const session = useSession();
  useEffect(() => { void restoreSessionQuietly(); }, []);

  if (session) {
    const label = `Dashboard, signed in as ${session.name}`;
    return variant === "desktop" ? (
      <Link href={homeFor(session.role)} aria-label={label} title={session.name} className="flex items-center gap-2.5 rounded-full border border-[#e3ebe7] bg-white py-1 pl-1 pr-3 text-sm font-semibold text-[#26352f] shadow-sm hover:bg-[#f8fbf9] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]">
        <Avatar name={session.name} size={32} />
        Dashboard
        <ChevronRight size={16} className="text-[#718079]" aria-hidden="true" />
      </Link>
    ) : (
      <Link href={homeFor(session.role)} onClick={onNavigate} aria-label={label} className="col-span-2 flex h-12 items-center gap-3 rounded-full border border-forest/25 bg-white pl-1.5 pr-4 text-sm font-semibold text-[#26352f]">
        <Avatar name={session.name} size={36} />
        <span className="flex-1">Dashboard</span>
        <ChevronRight size={18} className="text-[#718079]" aria-hidden="true" />
      </Link>
    );
  }

  return variant === "desktop" ? (
    <>
      <Link href={ROUTES.login} className="rounded-full px-4 py-2 text-sm font-semibold text-[var(--hdr-strong)] hover:bg-[var(--hdr-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]">
        Login
      </Link>
      <Link href={ROUTES.signup} className="whitespace-nowrap rounded-full bg-[var(--hdr-cta-bg)] px-5 py-2.5 text-sm font-semibold text-[var(--hdr-cta-fg)] shadow-[0_6px_18px_rgba(22,78,64,0.2)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--hdr-strong)]">
        Get Started
      </Link>
    </>
  ) : (
    <>
      <Link href={ROUTES.login} onClick={onNavigate} className="grid h-12 place-items-center rounded-full border border-forest/25 bg-white text-sm font-semibold text-forest">
        Login
      </Link>
      <Link href={ROUTES.signup} onClick={onNavigate} className="grid h-12 place-items-center rounded-full bg-forest text-sm font-semibold text-white">
        Get Started
      </Link>
    </>
  );
}
