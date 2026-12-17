"use client";
// What the signed-in admin can manage.
import Link from "next/link";
import { COLLECTIONS } from "@/lib/cms/collections";
import { PAGES } from "@/lib/cms/pages";
import { ADMIN_ROLE_LABELS, adminMay, type Permission } from "@/lib/cms/schema";
import { Header } from "@/components/site-admin/ui";
import { useSession } from "@/lib/session";

interface Card { href: string; title: string; note: string; permission: Permission }
const groups: { title: string; cards: Card[] }[] = [
  { title: "Pages: text, banners and video", cards: PAGES.map((page) => ({ href: `/admin/site/pages/${page.key}`, title: page.title, note: page.path, permission: "content" })) },
  { title: "Lists: add, edit, reorder and delete", cards: [
    ...COLLECTIONS.map((list): Card => ({ href: `/admin/site/lists/${list.key}`, title: list.title, note: `Add a ${list.singular}`, permission: list.permission })),
    { href: "/admin/blog", title: "Blog and company news", note: "Articles, industry updates and announcements", permission: "blog" },
    { href: "/admin/site/media", title: "Media library", note: "Uploaded pictures", permission: "media" },
  ] },
  { title: "Inbox and access", cards: [
    { href: "/admin/site/enquiries", title: "Enquiries", note: "Messages from the contact form", permission: "enquiries" },
    { href: "/admin/site/applications", title: "Job applications", note: "Applications and CVs", permission: "careers" },
    { href: "/admin/site/access", title: "Admin access", note: "Who can use this panel, and for what", permission: "team" },
  ] },
];

export default function SiteOverview() {
  const session = useSession();
  return (
    <div className="mx-auto max-w-[1200px]">
      <Header title="Website management" note={`You are signed in as ${ADMIN_ROLE_LABELS[session?.adminRole ?? "super"]}. Saved changes appear on the website straight away.`}>
        <a href="/" target="_blank" rel="noopener" className="rounded-xl border border-[#dce7e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#164d40]">View website</a>
      </Header>
      {groups.map((group) => {
        const cards = group.cards.filter((card) => adminMay(session?.adminRole, card.permission));
        return cards.length ? (
          <section key={group.title} className="mt-8">
            <h2 className="font-semibold text-[#26352f]">{group.title}</h2>
            <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {cards.map((card) => (
                <li key={card.href}>
                  <Link href={card.href} className="surface block h-full p-4 hover:border-[#a7d7c5]">
                    <span className="block font-semibold text-[#164d40]">{card.title}</span>
                    <span className="mt-1 block text-xs text-[#718079]">{card.note}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null;
      })}
    </div>
  );
}
