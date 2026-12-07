"use client";

import { useMemo, useSyncExternalStore } from "react";
import { subscribe, getSnapshot, getServerSnapshot } from "./engine/store-core.ts";

export * from "./engine/store-core.ts";

export function useStore() { return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot); }
export function useCases() { return useStore().cases; }
export function useCase(id: string) { const store = useStore(); return useMemo(() => store.cases.find((item) => item.id === id), [store.cases, id]); }
export function useFindings(caseId?: string) { const store = useStore(); return useMemo(() => store.findings.filter((item) => !caseId || item.caseId === caseId), [store.findings, caseId]); }
export function useDocuments(caseId?: string) { const store = useStore(); return useMemo(() => store.documents.filter((item) => !caseId || item.caseId === caseId), [store.documents, caseId]); }
export function useLineItems(caseId?: string) { const store = useStore(); return useMemo(() => store.lineItems.filter((item) => !caseId || item.caseId === caseId), [store.lineItems, caseId]); }
export function useNotifications(recipientId = "user-ananya") { const store = useStore(); return useMemo(() => store.notifications.filter((item) => item.recipientId === recipientId), [store.notifications, recipientId]); }
export function useAuditLogs() { return useStore().auditLogs; }
export function useEvidenceLinks(caseId?:string,lineId?:string) { const store=useStore(); return useMemo(()=>store.evidenceLinks.filter((link)=>(!caseId||link.caseId===caseId)&&(!lineId||link.lineId===lineId)),[store.evidenceLinks,caseId,lineId]); }
export function useEvidenceRequests(caseId?:string) { const store=useStore(); return useMemo(()=>store.evidenceRequests.filter((request)=>!caseId||request.caseId===caseId),[store.evidenceRequests,caseId]); }
export function useEvidencePolicies() { return useStore().evidencePolicies; }
export function useAuditChecks(caseId?:string,lineId?:string) { const store=useStore(); return useMemo(()=>store.auditChecks.filter((check)=>(!caseId||check.caseId===caseId)&&(!lineId||check.lineId===lineId)),[store.auditChecks,caseId,lineId]); }
export function useAuditReviews(caseId?:string,lineId?:string) { const store=useStore(); return useMemo(()=>store.auditReviews.filter((review)=>(!caseId||review.caseId===caseId)&&(!lineId||review.lineId===lineId)),[store.auditReviews,caseId,lineId]); }
export function useRateRules() { return useStore().rateRules; }
export function usePackageRules() { return useStore().packageRules; }
export function useBillVersions(caseId?:string) { const store=useStore(); return useMemo(()=>store.billVersions.filter((version)=>!caseId||version.caseId===caseId),[store.billVersions,caseId]); }
export function useReportSnapshots(caseId?:string) { const store=useStore(); return useMemo(()=>store.reportSnapshots.filter((report)=>!caseId||report.caseId===caseId),[store.reportSnapshots,caseId]); }
export function useLineCorrections(caseId?:string,lineId?:string) { const store=useStore(); return useMemo(()=>store.lineCorrections.filter((correction)=>(!caseId||correction.caseId===caseId)&&(!lineId||correction.lineId===lineId)),[store.lineCorrections,caseId,lineId]); }
export function useFeedback(caseId?:string) { const store=useStore(); return useMemo(()=>(store.feedback??[]).filter((item)=>!caseId||item.caseId===caseId),[store.feedback,caseId]); }
export function useDeadlineRules() { return useStore().deadlineRules ?? []; }
