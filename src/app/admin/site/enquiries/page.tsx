"use client";
import { InboxScreen } from "@/components/site-admin/InboxScreen";
import { Needs } from "@/components/site-admin/ui";

export default function Enquiries() {
  return <Needs permission="enquiries"><InboxScreen inbox="enquiries" /></Needs>;
}
