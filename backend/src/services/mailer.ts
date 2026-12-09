/**
 * Sends transactional email (verification and password-reset links) through Resend's HTTP API.
 * No SDK is needed: one authenticated POST. The API key stays on the server.
 */
export interface MailMessage { to: string; subject: string; html: string; text: string }
export interface Mailer { send(message: MailMessage): Promise<void> }

export class ResendMailer implements Mailer {
  constructor(private readonly apiKey: string, private readonly from: string) {}
  async send(message: MailMessage) {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: this.from, to: [message.to], subject: message.subject, html: message.html, text: message.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      // Resend explains problems such as an unverified sending domain; surface that to the logs, never the key.
      const detail = await response.text().catch(() => "");
      throw new Error(`Resend responded ${response.status}: ${detail.slice(0, 300)}`);
    }
  }
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

function layout(heading: string, intro: string, buttonLabel: string, link: string, footnote: string) {
  const safeLink = escapeHtml(link);
  return `<!DOCTYPE html><html><body style="margin:0;background:#f4f7f5;font-family:Helvetica,Arial,sans-serif;color:#26352f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="480" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;padding:32px">
<tr><td style="font-size:20px;font-weight:bold;color:#164d40">MedAudit</td></tr>
<tr><td style="padding-top:20px;font-size:18px;font-weight:bold">${escapeHtml(heading)}</td></tr>
<tr><td style="padding-top:12px;font-size:15px;line-height:24px">${escapeHtml(intro)}</td></tr>
<tr><td style="padding:24px 0"><a href="${safeLink}" style="background:#1e7a5f;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 22px;border-radius:10px;display:inline-block">${escapeHtml(buttonLabel)}</a></td></tr>
<tr><td style="font-size:13px;line-height:20px;color:#65756f">If the button does not work, copy this address into your browser:<br><span style="word-break:break-all">${safeLink}</span></td></tr>
<tr><td style="padding-top:20px;font-size:13px;line-height:20px;color:#65756f">${escapeHtml(footnote)}</td></tr>
</table></td></tr></table></body></html>`;
}

export function verificationEmail(name: string, link: string): Omit<MailMessage, "to"> {
  const intro = `Hi ${name.split(" ")[0] || "there"}, confirm this email address to finish creating your MedAudit account.`;
  const footnote = "This link works for 24 hours. If you did not create a MedAudit account, you can ignore this email.";
  return {
    subject: "Confirm your email for MedAudit",
    html: layout("Confirm your email", intro, "Confirm email", link, footnote),
    text: `${intro}\n\n${link}\n\n${footnote}`,
  };
}

export function passwordResetEmail(name: string, link: string): Omit<MailMessage, "to"> {
  const intro = `Hi ${name.split(" ")[0] || "there"}, use the button below to choose a new password for your MedAudit account.`;
  const footnote = "This link works for 1 hour and can be used once. If you did not ask for this, you can ignore this email; your password has not changed.";
  return {
    subject: "Reset your MedAudit password",
    html: layout("Choose a new password", intro, "Choose a new password", link, footnote),
    text: `${intro}\n\n${link}\n\n${footnote}`,
  };
}
