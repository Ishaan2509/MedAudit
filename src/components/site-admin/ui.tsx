"use client";
import Link from "next/link";
import { adminMay, type Permission } from "@/lib/cms/schema";
import { API_MODE } from "@/lib/remote";
import { useSession } from "@/lib/session";

export const field = "mt-1 w-full rounded-xl border border-[#dce7e1] bg-white px-3 py-2.5 text-sm font-normal";
export const primary = "rounded-xl bg-[#1e7a5f] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#164d40] disabled:opacity-60";
export const secondary = "rounded-xl border border-[#dce7e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#164d40] disabled:opacity-60";
export const action = "text-sm font-semibold text-[#1e7a5f] disabled:opacity-40";
export const danger = "text-sm font-semibold text-[#9c4a3b]";
export const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export function Header({ title, note, children }: { title: string; note?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-sm text-[#718079]">Public website</p>
        <h1 className="mt-1 font-serif text-3xl font-semibold text-[#164d40]">{title}</h1>
        {note ? <p className="mt-1 max-w-2xl text-sm text-[#56635e]">{note}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </header>
  );
}

/** Shows a screen only to admin roles that may use it. The server refuses the requests either way. */
export function Needs({ permission, children }: { permission: Permission; children: React.ReactNode }) {
  const session = useSession();
  if (!API_MODE) return <p className="surface p-5 text-sm">Website management needs the real backend. It is not available in the browser-only demo.</p>;
  if (!adminMay(session?.adminRole, permission)) return <p role="alert" className="surface p-5 text-sm">Your admin role does not include this section. <Link href="/admin/site" className={action}>Back to the overview</Link></p>;
  return <>{children}</>;
}
