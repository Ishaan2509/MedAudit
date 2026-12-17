"use client";
// Super admins decide who can use the website panel and what each person manages.
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { PasswordInput } from "@/components/PasswordInput";
import { Header, Needs, action, danger, field, primary } from "@/components/site-admin/ui";
import { ADMIN_ROLES, ADMIN_ROLE_HELP, ADMIN_ROLE_LABELS, type AdminRole } from "@/lib/cms/schema";
import { addAdmin, listAdmins, removeAdmin, setAdminRole, type AdminAccount } from "@/lib/cms-client";
import { useSession } from "@/lib/session";

export default function AccessScreen() {
  return <Needs permission="team"><Access /></Needs>;
}

const empty = { name: "", email: "", password: "", adminRole: "editor" as AdminRole, existing: false };

function Access() {
  const me = useSession();
  const [admins, setAdmins] = useState<AdminAccount[]>();
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const load = () => listAdmins().then((reply) => { if (reply.data) { setAdmins(reply.data.admins); setError(undefined); } else setError(reply.message ?? "Could not load"); });
  useEffect(() => { void load(); }, []);

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    const reply = await addAdmin(form);
    setBusy(false);
    if (!reply.data) return void toast.error(reply.message ?? "Could not add the admin");
    toast.success("Admin added");
    setForm(empty);
    await load();
  };
  const change = async (admin: AdminAccount, role: AdminRole) => {
    const reply = await setAdminRole(admin.id, role);
    if (reply.data) toast.success("Role updated"); else toast.error(reply.message ?? "Could not change the role");
    await load();
  };
  const remove = async (admin: AdminAccount) => {
    if (!window.confirm(`Remove ${admin.name}'s access to the website panel?`)) return;
    const reply = await removeAdmin(admin.id);
    if (reply.data) toast.success("Access removed"); else toast.error(reply.message ?? "Could not remove");
    await load();
  };

  return (
    <div className="mx-auto max-w-[1000px]">
      <Link href="/admin/site" className={action}>← Website management</Link>
      <Header title="Admin access" note="These roles cover the public website only. None of them can see patient cases." />
      {error ? <p role="alert" className="surface mt-6 p-5 text-sm">{error}</p> : null}
      <div className="surface mt-6 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-[#718079]"><tr>{["Name", "Email", "Role", "Actions"].map((heading) => <th key={heading} scope="col" className="px-4 py-3 font-semibold">{heading}</th>)}</tr></thead>
          <tbody>
            {admins?.map((admin) => (
              <tr key={admin.id} className="border-t border-[#e8efeb]">
                <td className="px-4 py-3 font-semibold">{admin.name}{admin.id === me?.userId ? " (you)" : ""}</td>
                <td className="px-4 py-3">{admin.email}</td>
                <td className="px-4 py-3">
                  <select aria-label={`Role for ${admin.name}`} className={field} value={admin.adminRole} disabled={admin.id === me?.userId} onChange={(event) => void change(admin, event.target.value as AdminRole)}>
                    {ADMIN_ROLES.map((role) => <option key={role} value={role}>{ADMIN_ROLE_LABELS[role]}</option>)}
                  </select>
                </td>
                <td className="px-4 py-3">{admin.id === me?.userId ? "—" : <button type="button" className={danger} onClick={() => void remove(admin)}>Remove access</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={(event) => void add(event)} className="surface mt-6 grid gap-4 p-5 sm:grid-cols-2">
        <h2 className="font-semibold sm:col-span-2">Add an admin</h2>
        <label className="flex items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" checked={form.existing} onChange={(event) => setForm({ ...form, existing: event.target.checked })} />Use the existing account for this email (they keep their own password)</label>
        <label className="text-sm font-semibold">Email<input type="email" required className={field} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label className="text-sm font-semibold">Role
          <select className={field} value={form.adminRole} onChange={(event) => setForm({ ...form, adminRole: event.target.value as AdminRole })}>
            {ADMIN_ROLES.map((role) => <option key={role} value={role}>{ADMIN_ROLE_LABELS[role]}</option>)}
          </select>
          <span className="mt-1 block text-xs font-normal text-[#718079]">{ADMIN_ROLE_HELP[form.adminRole]}</span>
        </label>
        {form.existing ? null : (
          <>
            <label className="text-sm font-semibold">Name<input required minLength={2} maxLength={100} className={field} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label className="text-sm font-semibold">Temporary password (12 characters or more)
              <PasswordInput autoComplete="new-password" className={field} value={form.password} onChange={(password) => setForm({ ...form, password })} />
              <span className="mt-1 block text-xs font-normal text-[#718079]">Give it to them privately.</span>
            </label>
          </>
        )}
        <div className="sm:col-span-2"><button type="submit" className={primary} disabled={busy}>Add admin</button></div>
      </form>
    </div>
  );
}
