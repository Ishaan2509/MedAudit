import { CheckCircle2, CircleDashed, FileText, Paperclip, TriangleAlert } from "lucide-react";
import { Container, DemoLabel, PrimaryButton, SecondaryButton } from "./ui";
import { HeroVisual } from "./three/HeroVisual";
import { ROUTES } from "./site";

export function Hero() {
  return (
    <section
      aria-labelledby="hero-title"
      data-header-dark
      className="hero-stage relative -mt-[72px] overflow-hidden pt-[72px] text-white"
    >
      {/* Layered light: purely decorative. */}
      <div aria-hidden="true" className="hero-glow pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-b from-transparent to-ivory" />

      <Container className="relative grid items-center gap-12 pb-28 pt-12 sm:pt-16 lg:min-h-[min(86vh,820px)] lg:grid-cols-[1fr_1.05fr] lg:gap-6 lg:pb-36 lg:pt-16">
        <div className="relative z-10">
          <p className="hero-in inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-sage-soft backdrop-blur-sm" style={{ "--d": "0ms" } as React.CSSProperties}>
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#7fe6c2] opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[#7fe6c2]" />
            </span>
            Medical bill audit for patients in India
          </p>
          <h1 id="hero-title" className="hero-in mt-6 text-[2.6rem] font-extrabold leading-[1.04] tracking-[-0.025em] sm:text-[3.4rem] lg:text-[4rem]" style={{ "--d": "80ms" } as React.CSSProperties}>
            Your medical bill deserves a{" "}
            <span className="bg-gradient-to-r from-[#9fe3c6] via-[#d6f3e6] to-[#9fe3c6] bg-clip-text text-transparent">second look.</span>
          </h1>
          <p className="hero-in mt-6 max-w-xl text-lg leading-8 text-[#c9dcd2]" style={{ "--d": "160ms" } as React.CSSProperties}>
            Understand hospital charges, identify potential billing discrepancies, and get evidence-backed guidance on what to do next.
          </p>
          <div className="hero-in mt-9 flex flex-col gap-3 sm:flex-row" style={{ "--d": "240ms" } as React.CSSProperties}>
            <PrimaryButton href={ROUTES.signup} tone="light" className="shadow-[0_10px_40px_-8px_rgba(127,230,194,0.55)]">
              Review My Medical Bill
            </PrimaryButton>
            <SecondaryButton href="/#how-it-works" tone="light" className="backdrop-blur-sm">
              See How It Works
            </SecondaryButton>
          </div>
          <ul className="hero-in mt-10 grid max-w-xl gap-3 text-sm text-[#b9cfc5] sm:grid-cols-3" style={{ "--d": "320ms" } as React.CSSProperties}>
            {["Every flag shows its evidence", "Human review for complex cases", "You decide what gets sent"].map((point) => (
              <li key={point} className="flex items-start gap-2">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0 text-[#7fe6c2]" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <div className="hero-in relative mx-auto w-full max-w-[540px] lg:mx-0 lg:max-w-none lg:justify-self-end" style={{ "--d": "200ms" } as React.CSSProperties}>
          <div className="mb-3 flex justify-end lg:absolute lg:-top-8 lg:right-0 lg:z-10 lg:mb-0">
            <DemoLabel tone="light" />
          </div>
          <HeroVisual fallback={<HeroPreview />} />
        </div>
      </Container>
    </section>
  );
}

const BILL_LINES = [
  { item: "Room rent · twin sharing × 3 days", amount: "13,500" },
  { item: "CBC (complete blood count)", amount: "650" },
  { item: "CBC (complete blood count)", amount: "650", flag: true },
  { item: "Inj. Ceftriaxone 1 g × 10", amount: "4,800" },
  { item: "Surgical consumables kit", amount: "6,200" },
] as const;

/** Static illustration of a bill being reviewed, and the fallback for devices without the 3D scene. All names and figures are invented. */
function HeroPreview() {
  return (
    <figure className="relative mx-auto w-full max-w-[520px] lg:ml-auto lg:mr-0" aria-labelledby="hero-preview-caption">
      <figcaption id="hero-preview-caption" className="sr-only">
        Demonstration with fictional data: a hospital bill with five line items next to a MedAudit report showing one item verified, one duplicate charge confirmed, one item needing reconciliation and one item needing more evidence.
      </figcaption>

      {/* Bill */}
      <div aria-hidden="true" className="relative rounded-3xl border border-white/40 bg-white p-5 pb-14 shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)] sm:mr-16 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">Final hospital bill</p>
            <p className="mt-1 text-sm font-bold text-ink">Sample Multispeciality Hospital</p>
            <p className="text-xs text-ink-muted">IP No. 00000 · Patient: A. Example</p>
          </div>
          <FileText size={22} className="text-forest/60" />
        </div>
        <ul className="mt-5 divide-y divide-dashed divide-forest/10 text-[13px]">
          {BILL_LINES.map((line, index) => (
            <li key={index} className={`flex items-center justify-between gap-3 py-2.5 ${"flag" in line ? "-mx-2 rounded-lg bg-[#fdf3e7] px-2" : ""}`}>
              <span className="text-ink">{line.item}</span>
              <span className="font-semibold tabular-nums text-ink">₹{line.amount}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center justify-between border-t border-forest/10 pt-3 text-sm">
          <span className="font-semibold text-ink-muted">Bill total (42 items)</span>
          <span className="font-bold tabular-nums text-ink">₹1,84,350</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-[11px] text-ink-muted">
          {["Discharge summary", "Lab reports", "Medication chart", "Package estimate"].map((doc) => (
            <span key={doc} className="inline-flex items-center gap-1 rounded-full bg-ivory px-2.5 py-1">
              <Paperclip size={11} />
              {doc}
            </span>
          ))}
        </div>
      </div>

      {/* Report */}
      <div aria-hidden="true" className="relative -mt-10 ml-6 rounded-3xl border border-white/15 bg-[#0f3a30]/95 p-5 text-white shadow-[0_40px_90px_-30px_rgba(0,0,0,0.75)] backdrop-blur sm:-mt-24 sm:ml-auto sm:w-[78%] sm:p-6">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-sage-soft">MedAudit report</p>
          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] text-sage-soft">Analyst reviewed</span>
        </div>
        <ul className="mt-4 space-y-2.5 text-[13px]">
          <ReportRow icon={<CheckCircle2 size={15} className="text-[#9fd9bd]" />} label="Room rent matches estimate" status="Verified" />
          <ReportRow icon={<TriangleAlert size={15} className="text-[#f4c48a]" />} label="CBC billed twice" status="Confirmed" />
          <ReportRow icon={<CircleDashed size={15} className="text-[#f4c48a]" />} label="10 vials billed, 8 given" status="Potential" />
          <ReportRow icon={<CircleDashed size={15} className="text-[#c9d8d1]" />} label="Kit vs. package scope" status="Needs evidence" />
        </ul>
        <div className="mt-4 rounded-2xl bg-white/10 p-3 text-xs leading-5 text-[#e3eee8]">
          <span className="font-semibold text-white">Suggested next step:</span> ask the billing desk to explain the second CBC charge.
        </div>
      </div>
    </figure>
  );
}

function ReportRow({ icon, label, status }: { icon: React.ReactNode; label: string; status: string }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl bg-white/[0.06] px-3 py-2">
      <span className="flex min-w-0 items-center gap-2">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      <span className="shrink-0 text-[11px] font-semibold text-sage-soft">{status}</span>
    </li>
  );
}
