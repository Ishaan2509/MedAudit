import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function Container({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`mx-auto w-full max-w-6xl px-5 sm:px-8 ${className}`}>{children}</div>;
}

export function Eyebrow({ children, tone = "dark" }: { children: React.ReactNode; tone?: "dark" | "light" }) {
  return (
    <p className={`text-xs font-bold uppercase tracking-[0.16em] ${tone === "light" ? "text-sage-soft" : "text-teal"}`}>{children}</p>
  );
}

export function SectionHeading({ id, eyebrow, title, intro, tone = "dark", align = "left" }: {
  id: string;
  eyebrow: string;
  title: React.ReactNode;
  intro?: React.ReactNode;
  tone?: "dark" | "light";
  align?: "left" | "center";
}) {
  const light = tone === "light";
  return (
    <div className={`reveal max-w-2xl ${align === "center" ? "mx-auto text-center" : ""}`}>
      <Eyebrow tone={tone}>{eyebrow}</Eyebrow>
      <h2 id={id} className={`mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl ${light ? "text-white" : "text-ink"}`}>{title}</h2>
      {intro ? <p className={`mt-4 text-base leading-7 sm:text-lg sm:leading-8 ${light ? "text-[#d5e4dc]" : "text-ink-muted"}`}>{intro}</p> : null}
    </div>
  );
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest";
const focusRingLight = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

export function PrimaryButton({ href, children, tone = "dark", className = "" }: { href: string; children: React.ReactNode; tone?: "dark" | "light"; className?: string }) {
  const colours = tone === "light" ? "bg-white text-forest hover:bg-sage-soft" : "bg-forest text-white hover:bg-[#0f3b30]";
  return (
    <Link href={href} className={`group inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold shadow-[0_6px_20px_rgba(22,78,64,0.18)] ${colours} ${tone === "light" ? focusRingLight : focusRing} ${className}`}>
      {children}
      <ArrowRight size={16} aria-hidden="true" className="transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
    </Link>
  );
}

export function SecondaryButton({ href, children, tone = "dark", className = "" }: { href: string; children: React.ReactNode; tone?: "dark" | "light"; className?: string }) {
  const colours = tone === "light" ? "border-white/40 text-white hover:bg-white/10" : "border-forest/25 bg-white/60 text-forest hover:border-forest/50 hover:bg-white";
  return (
    <Link href={href} className={`inline-flex h-12 items-center justify-center rounded-full border px-6 text-sm font-semibold ${colours} ${tone === "light" ? focusRingLight : focusRing} ${className}`}>
      {children}
    </Link>
  );
}

/** Small badge used wherever sample data appears, so nothing reads as a real patient record. */
export function DemoLabel({ children = "Demonstration · fictional data", tone = "dark" }: { children?: React.ReactNode; tone?: "dark" | "light" }) {
  const colours = tone === "light" ? "border-white/30 bg-white/[0.07] text-sage-soft backdrop-blur-sm" : "border-forest/30 bg-white/80 text-forest";
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border border-dashed px-2.5 py-1 text-[11px] font-semibold ${colours}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-hidden="true" />
      {children}
    </span>
  );
}
