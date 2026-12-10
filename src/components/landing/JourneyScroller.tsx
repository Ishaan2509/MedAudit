"use client";

import { useEffect, useRef, useState } from "react";
import { Check, FileText, Mail, Paperclip, ScanLine, TriangleAlert, Upload } from "lucide-react";

export type JourneyStep = { icon: React.ReactNode; title: string; body: React.ReactNode };

/**
 * Scroll-told customer journey. On large screens a sticky stage on the left changes scene as each step
 * scrolls through the middle of the viewport (GSAP ScrollTrigger); a rail fills with progress. On small
 * screens each step simply shows its own scene inline. Every scene is decorative: the step text carries
 * the meaning, so nothing is lost without JavaScript or with reduced motion.
 */
export function JourneyScroller({ steps }: { steps: JourneyStep[] }) {
  const [active, setActive] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  const fill = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled || !list.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const items = Array.from(list.current!.querySelectorAll<HTMLElement>("[data-step]"));
        items.forEach((item, index) => {
          ScrollTrigger.create({
            trigger: item,
            start: "top 55%",
            end: "bottom 55%",
            onToggle: (self) => {
              if (self.isActive) setActive(index);
            },
          });
        });
        if (fill.current) {
          gsap.fromTo(
            fill.current,
            { scaleY: 0 },
            { scaleY: 1, ease: "none", scrollTrigger: { trigger: list.current, start: "top 55%", end: "bottom 55%", scrub: 0.4 } },
          );
        }
      }, list);
      cleanup = () => ctx.revert();
    })();
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  return (
    <div className="mt-14 grid gap-12 lg:mt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
      {/* Sticky stage (large screens). */}
      <div className="hidden lg:block">
        <div className="sticky top-[calc(50vh-280px)]">
          <Stage active={active} />
          <div className="mt-5 flex justify-center gap-2" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? "w-8 bg-forest" : "w-1.5 bg-forest/25"}`} />
            ))}
          </div>
        </div>
      </div>

      <ol ref={list} className="relative">
        <span aria-hidden="true" className="absolute bottom-6 left-[23px] top-6 w-px bg-forest/15" />
        <span ref={fill} aria-hidden="true" className="absolute bottom-6 left-[23px] top-6 w-px origin-top bg-gradient-to-b from-teal to-forest" style={{ transform: "scaleY(0)" }} />
        {steps.map((step, i) => (
          <li
            key={step.title}
            data-step
            className={`relative grid grid-cols-[48px_1fr] gap-5 pb-14 last:pb-0 lg:min-h-[62vh] lg:items-center lg:pb-0 ${i === active ? "" : "lg:[&_.step-copy]:opacity-60"}`}
          >
            <span
              className={`relative z-10 grid h-12 w-12 place-items-center self-start rounded-full ring-8 ring-white transition-colors duration-500 lg:self-center ${i <= active ? "bg-forest text-white" : "bg-sage-soft text-forest"}`}
              aria-hidden="true"
            >
              {step.icon}
            </span>
            <div className="step-copy transition-opacity duration-500">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-teal">Step {i + 1}</p>
              <h3 className="mt-1.5 text-xl font-bold text-ink">{step.title}</h3>
              <div className="mt-2 text-[15px] leading-7 text-ink-muted">{step.body}</div>
              <div className="mt-6 lg:hidden">
                <SceneFrame>
                  <Scene index={i} active />
                </SceneFrame>
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function SceneFrame({ children }: { children: React.ReactNode }) {
  return (
    <div aria-hidden="true" className="relative overflow-hidden rounded-[28px] bg-mint px-4 py-6 shadow-[0_24px_60px_-30px_rgba(22,78,64,0.3)] ring-1 ring-forest/10 [perspective:1200px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_30%,rgba(167,215,197,0.45),transparent_70%)]" />
      <div className="relative">{children}</div>
    </div>
  );
}

function Stage({ active }: { active: number }) {
  return (
    <div aria-hidden="true" className="relative h-[520px] overflow-hidden rounded-[32px] bg-mint shadow-[0_30px_80px_-40px_rgba(22,78,64,0.35)] ring-1 ring-forest/10 [perspective:1400px]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_35%,rgba(167,215,197,0.5),transparent_70%)]" />
      <div className="hero-grid pointer-events-none absolute inset-0 opacity-70" />
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`absolute inset-0 grid place-items-center p-10 transition-all duration-700 ease-[cubic-bezier(0.2,0.7,0.1,1)] motion-reduce:transition-none [transform-style:preserve-3d] ${
            i === active
              ? "opacity-100 [transform:none]"
              : i < active
                ? "pointer-events-none opacity-0 [transform:translateY(-40px)_rotateX(10deg)_scale(0.94)]"
                : "pointer-events-none opacity-0 [transform:translateY(40px)_rotateX(-10deg)_scale(0.94)]"
          }`}
        >
          <Scene index={i} active={i === active} />
        </div>
      ))}
    </div>
  );
}

const DOCS = ["Hospital bill", "Discharge summary", "Lab reports", "Prescriptions", "Pharmacy records", "Insurance policy"];
const CHECKS = [
  { label: "Arithmetic and totals", ok: true },
  { label: "Quantities vs. records", ok: false },
  { label: "Duplicate entries", ok: false },
  { label: "Package terms", ok: true },
];
const OUTCOME_ROWS = [
  { label: "Verified legitimate", dot: "bg-[#2f8f6a]", n: 36 },
  { label: "Confirmed discrepancy", dot: "bg-[#b4532a]", n: 1 },
  { label: "Potential discrepancy", dot: "bg-[#c98a1b]", n: 2 },
  { label: "Insufficient evidence", dot: "bg-[#7f8c87]", n: 3 },
];

function Scene({ index, active }: { index: number; active: boolean }) {
  const card = "w-full max-w-[400px] rounded-3xl bg-white p-5 text-ink sm:p-6 shadow-[0_24px_50px_-24px_rgba(22,78,64,0.4)] ring-1 ring-forest/5";
  const rise = (delay: number) => ({
    className: `transition-all duration-700 ease-out motion-reduce:transition-none ${active ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"}`,
    style: { transitionDelay: active ? `${delay}ms` : "0ms" },
  });

  if (index === 0) {
    return (
      <div className={`${card} [transform:rotateX(6deg)_rotateY(-8deg)]`}>
        <div className="grid place-items-center rounded-2xl border-2 border-dashed border-forest/20 bg-ivory px-4 py-5 text-center sm:py-7">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-forest text-white">
            <Upload size={22} />
          </span>
          <p className="mt-3 text-sm font-bold">Drop your documents</p>
          <p className="text-xs text-ink-muted">PDF, photos or scans</p>
        </div>
        <ul className="mt-4 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2 lg:grid-cols-2">
          {DOCS.map((doc, i) => (
            <li key={doc} {...rise(120 + i * 70)}>
              <span className="flex items-center gap-2 rounded-xl bg-[#f3f6f4] px-3 py-2 text-xs font-semibold">
                <Paperclip size={12} className="shrink-0 text-teal" />
                <span className="truncate">{doc}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (index === 1) {
    return (
      <div className={`${card} relative overflow-hidden [transform:rotateX(6deg)_rotateY(8deg)]`}>
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">Reviewing 42 line items</p>
          <ScanLine size={18} className="text-teal" />
        </div>
        <div className="relative mt-4 space-y-2.5">
          {[86, 64, 92, 70, 58, 80].map((w, i) => (
            <div key={i} className="flex items-center justify-between gap-3">
              <span className="h-2.5 rounded-full bg-[#e6ece9]" style={{ width: `${w * 0.7}%` }} />
              <span className="h-2.5 w-10 rounded-full bg-[#e6ece9]" />
            </div>
          ))}
          {active ? <span className="journey-scan pointer-events-none absolute inset-x-[-8px] h-8 rounded-md bg-gradient-to-b from-transparent via-[#7fe6c2]/40 to-transparent" /> : null}
        </div>
        <ul className="mt-5 space-y-2 border-t border-forest/10 pt-4">
          {CHECKS.map((c, i) => (
            <li key={c.label} {...rise(200 + i * 140)}>
              <span className="flex items-center justify-between text-sm">
                <span>{c.label}</span>
                {c.ok ? <Check size={16} className="text-[#2f8f6a]" /> : <TriangleAlert size={16} className="text-[#c98a1b]" />}
              </span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (index === 2) {
    return (
      <div className={`${card} [transform:rotateX(6deg)_rotateY(-6deg)]`}>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-muted">Audit outcomes</p>
        <ul className="mt-4 space-y-2.5">
          {OUTCOME_ROWS.map((row, i) => (
            <li key={row.label} {...rise(100 + i * 120)}>
              <span className="flex items-center justify-between rounded-2xl bg-[#f6f8f7] px-4 py-3 text-sm">
                <span className="flex items-center gap-2.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${row.dot}`} />
                  {row.label}
                </span>
                <span className="font-bold tabular-nums">{row.n}</span>
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs leading-5 text-ink-muted">Each outcome links to the record it is based on.</p>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-[400px] [transform:rotateX(6deg)_rotateY(6deg)]">
      <div className={card}>
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-mint text-forest">
            <Mail size={18} />
          </span>
          <div>
            <p className="text-sm font-bold">Clarification request</p>
            <p className="text-xs text-ink-muted">Draft · ready for your review</p>
          </div>
        </div>
        <div className="mt-5 space-y-2">
          {[100, 92, 96, 60].map((w, i) => (
            <span key={i} {...rise(100 + i * 90)}>
              <span className="block h-2.5 rounded-full bg-[#e6ece9]" style={{ width: `${w}%` }} />
            </span>
          ))}
        </div>
        <div {...rise(520)}>
          <div className="mt-5 flex items-center justify-between rounded-2xl bg-forest px-4 py-3 text-white">
            <span className="flex items-center gap-2 text-sm font-semibold">
              <FileText size={16} /> Audit report + evidence
            </span>
            <Check size={16} className="text-[#9fd9bd]" />
          </div>
        </div>
      </div>
    </div>
  );
}
