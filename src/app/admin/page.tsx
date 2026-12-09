import { redirect } from "next/navigation";

/** /admin has no page of its own: send staff to their dashboard (the layout still checks the role). */
export default function AdminIndex() {
  redirect("/admin/dashboard");
}
