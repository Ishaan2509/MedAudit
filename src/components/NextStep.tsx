"use client";

import Link from "next/link";
import { useMemo } from "react";
import { ArrowRight, CheckCircle2, Circle, Clock, Compass, ShieldAlert, TriangleAlert, UserRound } from "lucide-react";
import {
  useAuditChecks, useAuditReviews, useCase, useDocuments, useEvidenceLinks, useEvidenceRequests, useFindings, useLineItems,
} from "@/lib/services";
import { buildGuidance, shortNextStep } from "@/lib/guidance";
import type { Guidance, GuidanceCta, GuidanceRole, Owner, StepState } from "@/lib/guidance";

export function useGuidance(caseId: string, role: GuidanceRole): Guidance | undefined {
  const item = useCase(caseId);
  const lines = useLineItems(caseId);
  const evidenceLinks = useEvidenceLinks(caseId);
  const evidenceRequests = useEvidenceRequests(caseId);
  const auditChecks = useAuditChecks(caseId);
  const auditReviews = useAuditReviews(caseId);
  const findings = useFindings(caseId);
  const documents = useDocuments(caseId);
  return useMemo(() => item ? buildGuidance(role, {
    item, lines, evidenceLinks, evidenceRequests, auditChecks, auditReviews, findings, documentCount: documents.length,
  }) : undefined, [item, lines, evidenceLinks, evidenceRequests, auditChecks, auditReviews, findings, documents.length, role]);
}

const OWNER_LABEL: Record<Owner, { text: string; className: string }> = {
  you: { text: "Your turn", className: "bg-[#1e7a5f] text-white" },
  patient: { text: "Waiting on the patient", className: "bg-[#fff4d8] text-[#80611f]" },
  system: { text: "Automatic — no action needed", className: "bg-[#e8efeb] text-[#52635d]" },
  none: { text: "No action needed", className: "bg-[#e8efeb] text-[#52635d]" },
};

const PATIENT_OWNER_LABEL: Record<Owner, { text: string; className: string }> = {
  you: OWNER_LABEL.you,
  patient: { text: "Your turn", className: "bg-[#1e7a5f] text-white" },
  system: { text: "We are on it — no action needed", className: "bg-[#e8efeb] text-[#52635d]" },
  none: { text: "Nothing to do right now", className: "bg-[#e8efeb] text-[#52635d]" },
};

function StepIcon({ state }: { state: StepState }) {
  if (state === "done") return <CheckCircle2 size={16} className="text-[#1e7a5f]" aria-label="Done" />;
  if (state === "current") return <ArrowRight size={16} className="text-[#1e7a5f]" aria-label="Do this next" />;
  if (state === "waiting") return <Clock size={16} className="text-[#80611f]" aria-label="Waiting" />;
  if (state === "optional") return <Circle size={16} className="text-[#98a49f]" aria-label="Optional" />;
  return <Circle size={16} className="text-[#c4d3cb]" aria-label="To do" />;
}

const CTA_CLASS = "inline-flex h-10 items-center justify-center rounded-xl bg-[#1e7a5f] px-4 text-sm font-semibold text-white hover:bg-[#164d40]";
const ALT_CLASS = "inline-flex h-10 items-center justify-center rounded-xl border border-[#1e7a5f] px-4 text-sm font-semibold text-[#1e7a5f] hover:bg-[#f0f8f4]";

function CtaButton({ cta, primary, onAction, currentPath }: { cta: GuidanceCta; primary: boolean; onAction?: (cta: GuidanceCta) => void; currentPath?: string }) {
  const className = primary ? CTA_CLASS : ALT_CLASS;
  if (cta.kind === "link") {
    if (currentPath && cta.href === currentPath) return null;
    return <Link href={cta.href} className={className}>{cta.label}</Link>;
  }
  if (!onAction) return null;
  return <button type="button" onClick={() => onAction(cta)} className={className}>{cta.label}</button>;
}

/**
 * "What to do next" card. Answers three questions at every stage: whose turn is it, what exactly should happen next,
 * and why. The checklist below shows the whole stage so a reviewer can see what is done and what is still open.
 */
export function NextStepPanel({
  caseId, role, onAction, currentPath, compact = false,
}: { caseId: string; role: GuidanceRole; onAction?: (cta: GuidanceCta) => void; currentPath?: string; compact?: boolean }) {
  const guidance = useGuidance(caseId, role);
  if (!guidance) return null;
  const owner = (role === "patient" ? PATIENT_OWNER_LABEL : OWNER_LABEL)[guidance.owner];
  const position = guidance.journey.index + 1;
  return (
    <section aria-label="What to do next" className="mt-5 overflow-hidden rounded-2xl border border-[#cfe3d9] bg-[#f4faf7]" data-testid="next-step">
      <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#164d40]"><Compass size={14} />What to do next</span>
            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${owner.className}`} data-testid="next-step-owner">{owner.text}</span>
            <span className="text-xs text-[#718079]">Stage: {guidance.stage} · step {position} of {guidance.journey.total}</span>
          </div>
          <p className="mt-3 text-base font-semibold leading-7 text-[#164d40]" data-testid="next-step-headline">{guidance.headline}</p>
          {guidance.why ? <p className="mt-1 text-sm leading-6 text-[#52635d]">{guidance.why}</p> : null}
          {(guidance.cta || guidance.alternatives.length) ? (
            <div className="mt-4 flex flex-wrap gap-2">
              {guidance.cta ? <CtaButton cta={guidance.cta} primary onAction={onAction} currentPath={currentPath} /> : null}
              {guidance.alternatives.map((cta) => <CtaButton key={cta.label} cta={cta} primary={false} onAction={onAction} currentPath={currentPath} />)}
            </div>
          ) : null}
        </div>
        <ol className="flex shrink-0 gap-1 lg:flex-col" aria-label="Journey">
          {!compact ? guidance.journey.labels.map((label, index) => (
            <li key={label} className={`hidden items-center gap-2 text-[11px] lg:flex ${index === guidance.journey.index ? "font-semibold text-[#164d40]" : index < guidance.journey.index ? "text-[#1e7a5f]" : "text-[#98a49f]"}`}>
              <span className={`h-2 w-2 rounded-full ${index === guidance.journey.index ? "bg-[#1e7a5f] ring-4 ring-[#cfe9dd]" : index < guidance.journey.index ? "bg-[#1e7a5f]" : "bg-[#d3ddd8]"}`} />{label}
            </li>
          )) : null}
        </ol>
      </div>
      {guidance.warnings.length ? (
        <div className="border-t border-[#e9d4a7] bg-[#fffaf0] px-5 py-3" role="status">
          {guidance.warnings.map((warning) => <p key={warning} className="flex gap-2 text-sm text-[#80611f]"><TriangleAlert size={16} className="mt-0.5 shrink-0" />{warning}</p>)}
        </div>
      ) : null}
      {guidance.steps.length && !compact ? (
        <details open className="border-t border-[#dbeae2] px-5 py-3">
          <summary className="cursor-pointer text-sm font-semibold text-[#164d40]">Checklist for this stage</summary>
          <ul className="mt-3 space-y-2">
            {guidance.steps.map((step) => (
              <li key={step.key} className="flex gap-2.5 text-sm">
                <span className="mt-0.5 shrink-0"><StepIcon state={step.state} /></span>
                <span className={step.state === "done" ? "text-[#718079]" : step.state === "current" ? "font-semibold text-[#164d40]" : "text-[#3e4f48]"}>
                  {step.label}
                  {step.detail ? <span className="mt-0.5 block text-xs font-normal text-[#718079]">{step.detail}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {guidance.safety ? (
        <p className="flex gap-2 border-t border-[#dbeae2] bg-[#eef6f2] px-5 py-3 text-xs text-[#3e4f48]"><ShieldAlert size={15} className="mt-0.5 shrink-0 text-[#1e7a5f]" />{guidance.safety}</p>
      ) : null}
    </section>
  );
}

/** Compact "next step" for queue tables. */
export function NextStepCell({ caseId, role = "analyst" }: { caseId: string; role?: GuidanceRole }) {
  const item = useCase(caseId);
  const lines = useLineItems(caseId);
  const evidenceLinks = useEvidenceLinks(caseId);
  const evidenceRequests = useEvidenceRequests(caseId);
  const auditChecks = useAuditChecks(caseId);
  const auditReviews = useAuditReviews(caseId);
  const findings = useFindings(caseId);
  const summary = useMemo(() => item ? shortNextStep(role, { item, lines, evidenceLinks, evidenceRequests, auditChecks, auditReviews, findings }) : undefined,
    [item, lines, evidenceLinks, evidenceRequests, auditChecks, auditReviews, findings, role]);
  if (!summary) return null;
  const chip = summary.owner === "you" ? "bg-[#1e7a5f] text-white" : summary.owner === "patient" ? "bg-[#fff4d8] text-[#80611f]" : "bg-[#e8efeb] text-[#52635d]";
  return (
    <div className="max-w-[320px]">
      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${chip}`}>{summary.owner === "patient" ? <UserRound size={11} /> : null}{summary.who}</span>
      <p className="mt-1 text-xs leading-5 text-[#52635d]">{summary.text}</p>
    </div>
  );
}
