import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { OtpPurpose, OtpStore } from "../store/otp-store.js";
import type { SmsSender } from "./sms.js";
import { AuthError } from "./auth.js";

const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_SENDS_PER_HOUR = 5;
const MAX_ATTEMPTS = 5;

/** One-time SMS codes (PRD FR-001): short-lived, hashed at rest, rate limited, and locked after repeated wrong guesses. */
export class OtpService {
  constructor(private readonly store: OtpStore, private readonly sms: SmsSender | undefined, private readonly secret: string, private readonly exposeCodes: boolean) {}

  get enabled() { return !!this.sms; }

  private hash(key: string, code: string) { return createHmac("sha256", this.secret).update(`${key}|${code}`).digest("hex"); }

  /** Generates and sends a code. `deliver=false` keeps timing and rate limits identical without sending (unknown accounts). */
  async request(mobile: string, purpose: OtpPurpose, deliver = true): Promise<{ devCode?: string }> {
    if (!this.sms) throw new AuthError(503, "Sign-in by SMS code is not available right now");
    const key = `${purpose}:${mobile}`;
    const nowMs = Date.now();
    const existing = await this.store.get(key);
    const sends = (existing?.sends ?? []).filter((at) => nowMs - at < 60 * 60 * 1000);
    if (sends.length && nowMs - sends[sends.length - 1] < RESEND_COOLDOWN_MS) throw new AuthError(429, "Please wait 30 seconds before asking for another code");
    if (sends.length >= MAX_SENDS_PER_HOUR) throw new AuthError(429, "Too many codes requested. Try again in an hour.");
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    await this.store.put({ key, codeHash: this.hash(key, code), expiresAt: nowMs + CODE_TTL_MS, attempts: 0, sends: [...sends, nowMs] });
    if (deliver) await this.sms.send(mobile, `${code} is your MedAudit verification code. It expires in 5 minutes. Do not share it with anyone.`);
    return this.exposeCodes && deliver ? { devCode: code } : {};
  }

  /** Throws unless the code matches. A used or expired code can never be reused. */
  async verify(mobile: string, purpose: OtpPurpose, code: string) {
    const key = `${purpose}:${mobile}`;
    const record = await this.store.get(key);
    const invalid = new AuthError(401, "The code is incorrect or has expired");
    if (!record || record.expiresAt < Date.now() || !/^\d{6}$/.test(code)) throw invalid;
    if (record.attempts >= MAX_ATTEMPTS) { await this.store.delete(key); throw new AuthError(429, "Too many wrong codes. Request a new code."); }
    const expected = Buffer.from(record.codeHash, "hex");
    const actual = Buffer.from(this.hash(key, code), "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await this.store.put({ ...record, attempts: record.attempts + 1 });
      throw invalid;
    }
    // Keep the send history (rate limit) but make the code unusable.
    await this.store.put({ ...record, codeHash: "", expiresAt: 0, attempts: MAX_ATTEMPTS });
  }
}
