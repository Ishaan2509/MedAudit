import type { Metadata } from "next";
import Link from "next/link";
import { GUIDE } from "@/lib/guide";

export const metadata: Metadata = { title: "Page not found" };

const link = "font-semibold text-[#164d40] underline underline-offset-4";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-16">
      <h1 className="text-3xl font-bold">We couldn&rsquo;t find that page</h1>
      <p className="mt-3">The address may have changed. These may help:</p>
      <ul className="mt-6 space-y-3">
        <li><Link href="/" className={link}>MedAudit home</Link></li>
        <li><Link href={GUIDE.path} className={link}>{GUIDE.title}</Link></li>
        <li><Link href="/blog" className={link}>Blog</Link></li>
        <li><Link href="/login" className={link}>Sign in</Link></li>
      </ul>
    </main>
  );
}
