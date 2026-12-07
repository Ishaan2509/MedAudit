/** The four audit outcomes, shared by the workflow, feature and sample-report sections. */
export type OutcomeKey = "verified" | "confirmed" | "potential" | "insufficient";

export const OUTCOMES: readonly { key: OutcomeKey; label: string; dot: string; chip: string; description: string }[] = [
  { key: "verified", label: "Verified legitimate", dot: "bg-[#2f8f6a]", chip: "bg-[#e3f2ea] text-[#1b6249]", description: "The charge is supported by the available records." },
  { key: "confirmed", label: "Confirmed discrepancy", dot: "bg-[#b4532a]", chip: "bg-[#fbe7dc] text-[#8a3a17]", description: "The records clearly contradict the charge, and a reviewer has checked it." },
  { key: "potential", label: "Potential discrepancy", dot: "bg-[#c98a1b]", chip: "bg-[#fbf0d9] text-[#7a520c]", description: "Something does not line up yet. It needs clarification and is not a confirmed error." },
  { key: "insufficient", label: "Insufficient evidence", dot: "bg-[#7f8c87]", chip: "bg-[#ecefed] text-[#46524d]", description: "There are not enough records to decide either way. Missing records do not mean a service was not provided." },
];

export const OUTCOME_BY_KEY = Object.fromEntries(OUTCOMES.map((outcome) => [outcome.key, outcome])) as Record<OutcomeKey, (typeof OUTCOMES)[number]>;
