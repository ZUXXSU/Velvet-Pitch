import { asRecord, envBool, envStr, loadServiceAccount, signRs256, type ServiceAccount } from '@velvet-plugin/shared';

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

export class FcmRelay {
  private readonly enabled: boolean;
  private readonly sa: ServiceAccount | undefined;
  private readonly projectId: string | undefined;
  private readonly tokenUrl: string;
  private readonly fcmBase: string;
  private cached: { token: string; exp: number } | undefined;

  constructor() {
    this.enabled = envBool('PUSH_RELAY_TO_REAL', false);
    const file = envStr('PUSH_RELAY_SA_FILE');
    this.sa = this.enabled && file ? loadServiceAccount(file) : undefined;
    this.projectId = envStr('PUSH_RELAY_PROJECT_ID') ?? this.sa?.project_id;
    this.tokenUrl = envStr('PUSH_RELAY_TOKEN_URL', 'https://oauth2.googleapis.com/token');
    this.fcmBase = envStr('PUSH_RELAY_FCM_BASE', 'https://fcm.googleapis.com').replace(/\/+$/, '');
  }

  active(): boolean {
    return this.enabled && !!this.sa && !!this.projectId;
  }

  describe(): Record<string, unknown> {
    return { enabled: this.enabled, configured: this.active(), projectId: this.projectId, clientEmail: this.sa?.client_email };
  }

  private async accessToken(): Promise<string> {
    const now = Math.floor(Date.now() / 1000);
    if (this.cached && this.cached.exp - 60 > now) return this.cached.token;
    const sa = this.sa!;
    const assertion = signRs256({ iss: sa.client_email, scope: SCOPE, aud: this.tokenUrl, iat: now, exp: now + 3600 }, sa.private_key, sa.private_key_id);
    const res = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const json = asRecord(await res.json().catch(() => ({})));
    if (!res.ok || typeof json.access_token !== 'string') throw new Error(`token exchange failed (${res.status})`);
    this.cached = { token: json.access_token, exp: now + Number(json.expires_in ?? 3600) };
    return json.access_token;
  }

  async send(message: Record<string, unknown>): Promise<{ ok: boolean; status?: number; name?: string; error?: string }> {
    if (!this.active()) return { ok: false, error: 'relay not configured' };
    try {
      const token = await this.accessToken();
      const res = await fetch(`${this.fcmBase}/v1/projects/${encodeURIComponent(this.projectId!)}/messages:send`, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message }),
        signal: AbortSignal.timeout(10_000),
      });
      const json = asRecord(await res.json().catch(() => ({})));
      if (!res.ok) return { ok: false, status: res.status, error: String(asRecord(json.error).status ?? asRecord(json.error).message ?? res.statusText) };
      return { ok: true, status: res.status, name: typeof json.name === 'string' ? json.name : undefined };
    } catch (err) {
      return { ok: false, error: (err as Error).message };
    }
  }
}
