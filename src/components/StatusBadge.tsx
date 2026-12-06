import type { CaseStatus } from "@/lib/services";

export function StatusBadge({ status }: { status: CaseStatus | string }) {
  const tone =
    status === "Report Ready" || status === "Resolved" ? "bg-[#dff3ea] text-[#164d40]" :
    status.includes("Needs") || status.includes("More") || status === "Draft" ? "bg-[#fff4d8] text-[#80611f]" :
    status.includes("Awaiting") || status === "Expert Review" ? "bg-[#fde9e4] text-[#9a5548]" :
    "bg-[#edf2f0] text-[#52635d]";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${tone}`}>{status}</span>;
}
