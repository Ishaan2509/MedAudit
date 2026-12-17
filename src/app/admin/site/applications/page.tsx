"use client";
import { InboxScreen } from "@/components/site-admin/InboxScreen";
import { Needs } from "@/components/site-admin/ui";

export default function Applications() {
  return <Needs permission="careers"><InboxScreen inbox="applications" /></Needs>;
}
