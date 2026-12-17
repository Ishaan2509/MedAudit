"use client";
import { useState } from "react";
import Link from "next/link";
import { useLanguage } from "@/lib/i18n-store";
import type { Content } from "@/lib/cms/schema";
import { Sections } from "./Sections";

/** The privacy policy in English or Hindi. The text is managed in the admin panel. */
export function PolicyBody({ c, email }: { c: Content; email?: string }) {
  const appLanguage = useLanguage();
  const [override, setOverride] = useState<"en" | "hi" | null>(null);
  const hindi = (override ?? (appLanguage === "Hindi" ? "hi" : "en")) === "hi";
  return (
    <div lang={hindi ? "hi" : "en"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">{hindi ? c.updatedHi : c.updated}</p>
        <button type="button" onClick={() => setOverride(hindi ? "en" : "hi")} className="rounded-full border border-forest/30 px-4 py-1.5 text-sm font-semibold text-forest hover:bg-white">{hindi ? "Read in English" : "हिन्दी में पढ़ें"}</button>
      </div>
      <p className="mt-6">{hindi ? c.introHi : c.intro}</p>
      <Sections sections={hindi ? c.sectionsHi : c.sections} />
      <section>
        <h2>{hindi ? "गोपनीयता के बारे में हमसे संपर्क करें" : "Contact us about privacy"}</h2>
        <p className="mt-3">
          {email ? <>{hindi ? "अपनी जानकारी से जुड़े किसी भी अनुरोध के लिए लिखें:" : "For any request about your information, write to"} <a href={`mailto:${email}`} className="font-semibold text-forest underline underline-offset-4">{email}</a></> : null}
          {email ? " · " : null}
          <Link href="/contact?topic=Privacy%20request" className="font-semibold text-forest underline underline-offset-4">{hindi ? "संपर्क पृष्ठ" : "Contact page"}</Link>
        </p>
      </section>
    </div>
  );
}
