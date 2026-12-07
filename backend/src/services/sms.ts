import { env } from "../config/env.js";

/** Sends a text message. Messages never contain medical or bill details (PRD FR-035, §10.1). */
export interface SmsSender { readonly name: string; send(to: string, body: string): Promise<void> }

class ConsoleSms implements SmsSender {
  readonly name = "console";
  async send(to: string, body: string) { process.stdout.write(`[sms:console] to ${to.slice(0, 5)}•••${to.slice(-2)}: ${body}\n`); }
}

class TwilioSms implements SmsSender {
  readonly name = "twilio";
  constructor(private readonly sid: string, private readonly token: string, private readonly from: string) {}
  async send(to: string, body: string) {
    const response = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.sid)}/Messages.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: to, From: this.from, Body: body }),
    });
    if (!response.ok) throw new Error(`SMS provider returned ${response.status}`);
  }
}

export function createSmsSender(): SmsSender | undefined {
  if (env.SMS_PROVIDER === "console") return new ConsoleSms();
  if (env.SMS_PROVIDER === "twilio") return new TwilioSms(env.TWILIO_ACCOUNT_SID!, env.TWILIO_AUTH_TOKEN!, env.TWILIO_FROM!);
  return undefined;
}
