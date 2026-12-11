import mongoose from "mongoose";
import type { Services } from "../container.js";
import { env } from "../config/env.js";
import { isoDay } from "../../../src/lib/engine/reminders.ts";

/**
 * Delivers in-app notifications by email to people who keep email updates on (PRD FR-035).
 * Every outbound message is generic: no diagnosis, amounts or findings, only a prompt to sign in. Each
 * notification is sent at most once per channel (delivery log), and only when it is recent, so turning this on
 * never replays old notifications.
 */
export interface DeliveryLog { claim(key: string): Promise<boolean> }
export class MemoryDeliveryLog implements DeliveryLog {
  private keys = new Set<string>();
  async claim(key: string) { if (this.keys.has(key)) return false; this.keys.add(key); return true; }
}
const schema = new mongoose.Schema({ _id: String, at: Date }, { versionKey: false });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const DeliveryModel = (mongoose.models.NotificationDelivery ?? mongoose.model("NotificationDelivery", schema, "notification_deliveries")) as mongoose.Model<any>;
export class MongoDeliveryLog implements DeliveryLog {
  private ready?: Promise<unknown>;
  async claim(key: string) {
    this.ready ??= DeliveryModel.collection.createIndex({ at: 1 }, { expireAfterSeconds: 120 * 24 * 3600 }).catch(() => undefined);
    await this.ready;
    try { await DeliveryModel.create({ _id: key, at: new Date() }); return true; }
    catch (error) { if ((error as { code?: number }).code === 11000) return false; throw error; }
  }
}

const todayIST = (offsetDays = 0) => new Date(Date.now() + 5.5 * 3600_000 - offsetDays * 86_400_000).toISOString().slice(0, 10);
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

export async function dispatchNotifications(services: Services): Promise<{ ok: boolean; message: string; sent: number }> {
  const { runner, users, mailer, deliveries } = services;
  const recent = new Set([todayIST(), todayIST(1)]);
  const pending = await runner.read((state) => state.notifications.filter((n) => n.unread && n.recipientId !== "staff-team" && recent.has(isoDay(n.date) ?? "")).map((n) => ({ ...n })));
  const base = env.appUrl ?? "";
  let sent = 0;
  for (const n of pending.slice(0, 200)) {
    const user = await users.findById(n.recipientId);
    if (!user) continue;
    const prefs = user.preferences ?? { email: true };
    const link = `${base}/cases/${encodeURIComponent(n.caseId)}`;
    const send = async (channel: string, go: () => Promise<void>) => {
      if (!(await deliveries.claim(`${n.id}|${channel}`))) return;
      try { await go(); sent++; } catch (error) { console.error(`[notify:${channel}] ${error instanceof Error ? error.message.slice(0, 200) : String(error)}`); }
    };
    if (prefs.email !== false && mailer && user.email && user.emailVerified !== false) {
      await send("email", () => mailer.send({
        to: user.email, subject: "Update on your MedAudit case",
        text: `Hi ${user.name.split(" ")[0]},\n\nThere is an update on your MedAudit case ${n.caseId}. Sign in to see it${base ? `:\n${link}` : "."}\n\nYou can change how we contact you in Settings.`,
        html: `<p>Hi ${escapeHtml(user.name.split(" ")[0])},</p><p>There is an update on your MedAudit case <b>${escapeHtml(n.caseId)}</b>. Sign in to see it.</p>${base ? `<p><a href="${escapeHtml(link)}">Open your case</a></p>` : ""}<p style="color:#65756f;font-size:13px">You can change how we contact you in Settings.</p>`,
      }));
    }
  }
  return { ok: true, message: `${sent} message(s) sent`, sent };
}
