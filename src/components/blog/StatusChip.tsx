import type { BlogStatus } from "@/lib/blog";

const STYLE: Record<BlogStatus, string> = { draft: "bg-[#edf2f0] text-[#52635d]", scheduled: "bg-[#fdf1da] text-[#8a6422]", published: "bg-[#dff2e9] text-[#14634b]" };
export function StatusChip({ status }: { status: BlogStatus }) {
  return <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${STYLE[status]}`}>{status}</span>;
}
