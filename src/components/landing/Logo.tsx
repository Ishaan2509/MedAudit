import Link from "next/link";

/** MedAudit mark: the same "M" tile used on the sign-in page, so the brand reads consistently. */
export function Logo({ tone = "dark" }: { tone?: "dark" | "light" | "auto" }) {
  const light = tone === "light";
  const auto = tone === "auto";
  return (
    <Link href="/" className="group inline-flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--hdr-strong,#164d40)]" aria-label="MedAudit home">
      <span className={`grid h-9 w-9 place-items-center rounded-xl text-base font-extrabold ${auto ? "bg-[var(--hdr-cta-bg)] text-[var(--hdr-cta-fg)]" : light ? "bg-white text-forest" : "bg-forest text-white"}`} aria-hidden="true">
        M
      </span>
      <span className={`text-lg font-bold tracking-tight ${auto ? "text-[var(--hdr-strong)]" : light ? "text-white" : "text-forest"}`}>MedAudit</span>
    </Link>
  );
}
