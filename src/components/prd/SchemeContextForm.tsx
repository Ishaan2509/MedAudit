"use client";
// Scheme membership (patient declares) and verification (staff), which decide whether a scheme rate applies (FR-015).
import { act } from "@/lib/actions";
import type { AuditCase } from "@/lib/engine/store-core";
import { Badge, Field, Notice, area, formValues, input, primary, show } from "./ui";

export function SchemeContextForm({ item, actor, staff = false }: { item: AuditCase; actor: string; staff?: boolean }) {
  const ctx = item.schemeContext ?? {};
  const closed = ["Resolved", "Closed — No Action"].includes(item.status);
  const yesNo = (name: string, label: string, value?: boolean) => <Field label={label}><select name={name} defaultValue={value === undefined ? "" : value ? "yes" : "no"} className={input}><option value="">Not sure</option><option value="yes">Yes</option><option value="no">No</option></select></Field>;
  const parse = (value?: string) => (value === "yes" ? true : value === "no" ? false : undefined);
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-semibold">Scheme membership</span>{ctx.beneficiaryVerified ? <Badge tone="ok">Verified by {ctx.verifiedBy}</Badge> : (ctx.cghsBeneficiary || ctx.pmjayBeneficiary || ctx.stateSchemeBeneficiary) ? <Badge tone="warn">Declared, not yet verified</Badge> : <Badge>None declared</Badge>}</div>
    {item.schemeAssessment ? <Notice tone={item.schemeAssessment.status === "review" ? "warn" : "info"}>{item.schemeAssessment.rationale}</Notice> : null}
    <form className="grid gap-3 sm:grid-cols-2" onSubmit={async (event) => {
      event.preventDefault();
      const v = formValues(event.currentTarget);
      show(await act.saveSchemeContext({
        caseId: item.id, actor, context: {
          cghsBeneficiary: parse(v.cghsBeneficiary), pmjayBeneficiary: parse(v.pmjayBeneficiary), stateSchemeBeneficiary: parse(v.stateSchemeBeneficiary), stateSchemeName: v.stateSchemeName,
          ...(staff ? { cghsEmpanelled: parse(v.cghsEmpanelled), pmjayEmpanelled: parse(v.pmjayEmpanelled), stateSchemeEmpanelled: parse(v.stateSchemeEmpanelled), accreditation: (v.accreditation || undefined) as "NABH" | "non-NABH" | undefined, cityTier: v.cityTier, beneficiaryVerified: v.beneficiaryVerified === "yes", verificationNote: v.verificationNote } : {}),
        },
      }));
    }}>
      {yesNo("cghsBeneficiary", "Is the patient a CGHS cardholder?", ctx.cghsBeneficiary)}
      {yesNo("pmjayBeneficiary", "Does the patient have an Ayushman / PM-JAY card?", ctx.pmjayBeneficiary)}
      {yesNo("stateSchemeBeneficiary", "Covered by a state health scheme?", ctx.stateSchemeBeneficiary)}
      <Field label="State scheme name (if any)"><input name="stateSchemeName" defaultValue={ctx.stateSchemeName ?? ""} className={input}/></Field>
      {staff ? <>
        {yesNo("cghsEmpanelled", "Hospital CGHS-empanelled (checked against the list)?", ctx.cghsEmpanelled)}
        {yesNo("pmjayEmpanelled", "Hospital PM-JAY empanelled?", ctx.pmjayEmpanelled)}
        {yesNo("stateSchemeEmpanelled", "Hospital empanelled for the state scheme?", ctx.stateSchemeEmpanelled)}
        <Field label="Accreditation (selects the rate variant)"><select name="accreditation" defaultValue={ctx.accreditation ?? ""} className={input}><option value="">Not checked</option><option>NABH</option><option>non-NABH</option></select></Field>
        <Field label="City tier / class (if the schedule uses one)"><input name="cityTier" defaultValue={ctx.cityTier ?? ""} className={input}/></Field>
        <Field label="Membership verified from the card or letter?"><select name="beneficiaryVerified" defaultValue={ctx.beneficiaryVerified ? "yes" : "no"} className={input}><option value="no">No</option><option value="yes">Yes</option></select></Field>
        <div className="sm:col-span-2"><Field label="Verification note (what you checked)"><textarea name="verificationNote" required defaultValue={ctx.verificationNote ?? ""} className={area}/></Field></div>
      </> : <p className="text-xs text-[#718079] sm:col-span-2">A reviewer will check your card or letter and the hospital&apos;s empanelment. Scheme rates are used only once both are verified; otherwise they are shown as information only.</p>}
      <div className="sm:col-span-2"><button disabled={closed} className={primary}>{staff ? "Save verification" : "Save"}</button></div>
    </form>
  </div>;
}
