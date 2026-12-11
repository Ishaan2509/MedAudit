"use client";
// Patient-requested deletion of one case (files and personal details), with explicit confirmation.
import { useRouter } from "next/navigation";
import { act } from "@/lib/actions";
import type { AuditCase } from "@/lib/engine/store-core";
import { Section, danger, show } from "./ui";

export function DeleteCaseButton({ item, actor, isOwner }: { item: AuditCase; actor: string; isOwner: boolean }) {
  const router = useRouter();
  if (!isOwner) return null;
  return <Section title="Delete this case" hint="Deletes the case, its uploaded files, the report and every note about it. This cannot be undone. Download anything you want to keep first.">
    {item.legalHold ? <p className="text-sm text-[#80611f]">This case is under a legal hold and cannot be deleted yet. Contact us for details.</p>
      : <button type="button" className={danger} onClick={async () => {
        const typed = window.prompt(`To delete case ${item.id} permanently, type DELETE`);
        if (typed !== "DELETE") return;
        if (show(await act.requestCaseDeletion({ caseId: item.id, confirm: true, actor }))) router.push("/dashboard");
      }}>Delete case permanently</button>}
  </Section>;
}
