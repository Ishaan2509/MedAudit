import { createHash, randomBytes } from "node:crypto";

/**
 * "Sign in with Google" (OpenID Connect, authorization-code flow with PKCE). The browser is sent to Google; Google sends
 * it back with a one-time code that only this server, holding the client secret, can exchange. The profile is then read
 * from Google with the access token from that exchange, so it cannot be forged by the browser.
 */
export interface GoogleProfile { sub: string; email: string; emailVerified: boolean; name: string }
export interface GoogleClient {
  authorizeUrl(input: { redirectUri: string; state: string; codeChallenge: string }): string;
  exchange(input: { code: string; redirectUri: string; codeVerifier: string }): Promise<GoogleProfile>;
}

export const newPkce = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

export class GoogleOAuthClient implements GoogleClient {
  constructor(private readonly clientId: string, private readonly clientSecret: string) {}

  authorizeUrl(input: { redirectUri: string; state: string; codeChallenge: string }) {
    const params = new URLSearchParams({
      client_id: this.clientId, redirect_uri: input.redirectUri, response_type: "code", scope: "openid email profile",
      state: input.state, code_challenge: input.codeChallenge, code_challenge_method: "S256", prompt: "select_account",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  async exchange(input: { code: string; redirectUri: string; codeVerifier: string }): Promise<GoogleProfile> {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code: input.code, client_id: this.clientId, client_secret: this.clientSecret, redirect_uri: input.redirectUri, grant_type: "authorization_code", code_verifier: input.codeVerifier }),
    });
    const tokens = (await tokenResponse.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    if (!tokenResponse.ok || !tokens.access_token) throw new Error(`Google token exchange failed (${tokenResponse.status}): ${tokens.error ?? ""} ${tokens.error_description ?? ""}`.trim());
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${tokens.access_token}` } });
    const profile = (await profileResponse.json().catch(() => ({}))) as { sub?: string; email?: string; email_verified?: boolean; name?: string };
    if (!profileResponse.ok || !profile.sub || !profile.email) throw new Error(`Google profile request failed (${profileResponse.status})`);
    return { sub: profile.sub, email: profile.email, emailVerified: profile.email_verified === true, name: profile.name?.trim() || profile.email.split("@")[0] };
  }
}
