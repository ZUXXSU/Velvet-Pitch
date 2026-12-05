import { Injectable, Logger } from '@nestjs/common';
import { importPKCS8, SignJWT } from 'jose';
import { ConfigService } from '../../config/config.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, string>;
  deepLink?: string;
}

export interface PushResult {
  sent: number;
  invalidTokens: string[];
}

interface ServiceAccount {
  client_email: string;
  private_key: string;
  private_key_id?: string;
  token_uri?: string;
}

type Outcome = 'ok' | 'invalid' | 'error';

const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';
const CONCURRENCY = 10;

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private readonly projectId: string | undefined;
  private readonly apiBase: string;
  private readonly tokenUrl: string;
  private readonly webBase: string;
  private readonly account: ServiceAccount | null;
  private cachedToken: { value: string; expiresAt: number } | null = null;
  private pendingToken: Promise<string> | null = null;
  private warned = false;
  private delegate: ((userId: string, msg: PushMessage) => Promise<PushResult>) | null = null;

  constructor(
    config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.projectId = config.get('FCM_PROJECT_ID');
    this.apiBase = config.get('FCM_API_BASE').replace(/\/$/, '');
    this.tokenUrl = config.get('GOOGLE_TOKEN_URL');
    this.webBase = config.get('PUBLIC_WEB_URL').replace(/\/$/, '');
    const raw = config.get('FCM_CREDENTIALS');
    this.account = raw ? PushService.parseCredentials(raw) : null;
  }

  static parseCredentials(raw: string): ServiceAccount {
    const text = raw.trim().startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const parsed = JSON.parse(text) as ServiceAccount;
    if (!parsed.client_email || !parsed.private_key) throw new Error('FCM_CREDENTIALS must be a service-account JSON with client_email and private_key');
    return { ...parsed, private_key: parsed.private_key.replace(/\\n/g, '\n') };
  }

  isConfigured(): boolean {
    return Boolean(this.projectId && this.account);
  }

  setDelegate(fn: (userId: string, msg: PushMessage) => Promise<PushResult>): void {
    this.delegate = fn;
  }

  async sendFcmToken(token: string, msg: PushMessage): Promise<Outcome> {
    if (!this.isConfigured()) return 'error';
    return this.sendOne(await this.accessToken(), token, msg);
  }

  async sendToUser(userId: string, msg: PushMessage): Promise<PushResult> {
    if (this.delegate) return this.delegate(userId, msg);
    const devices = await this.prisma.deviceToken.findMany({ where: { userId, invalidAt: null }, select: { token: true } });
    return this.sendToTokens(
      devices.map((d) => d.token),
      msg,
    );
  }

  async sendToTokens(tokens: string[], msg: PushMessage): Promise<PushResult> {
    if (!this.isConfigured()) {
      if (!this.warned) {
        this.logger.warn('FCM is not configured (FCM_PROJECT_ID / FCM_CREDENTIALS); push notifications are disabled');
        this.warned = true;
      }
      return { sent: 0, invalidTokens: [] };
    }
    const unique = [...new Set(tokens.filter(Boolean))];
    if (!unique.length) return { sent: 0, invalidTokens: [] };
    const accessToken = await this.accessToken();
    let sent = 0;
    const invalidTokens: string[] = [];
    let cursor = 0;
    const worker = async () => {
      while (cursor < unique.length) {
        const token = unique[cursor++]!;
        const outcome = await this.sendOne(accessToken, token, msg);
        if (outcome === 'ok') sent++;
        else if (outcome === 'invalid') invalidTokens.push(token);
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, unique.length) }, worker));
    if (invalidTokens.length) {
      await this.prisma.deviceToken.deleteMany({ where: { token: { in: invalidTokens } } }).catch((err: unknown) => {
        this.logger.error(`Failed to delete unregistered device tokens: ${(err as Error).message}`);
      });
    }
    return { sent, invalidTokens };
  }

  private async sendOne(accessToken: string, token: string, msg: PushMessage): Promise<Outcome> {
    const data: Record<string, string> = { ...(msg.data ?? {}) };
    if (msg.deepLink) data.deepLink = msg.deepLink;
    const webLink = this.webLink(msg.deepLink);
    const body = {
      message: {
        token,
        notification: { title: msg.title, body: msg.body },
        data,
        android: { priority: 'HIGH', notification: { channel_id: 'velvet_default', click_action: 'FLUTTER_NOTIFICATION_CLICK' } },
        apns: { headers: { 'apns-priority': '10', 'apns-push-type': 'alert' }, payload: { aps: { sound: 'default', 'mutable-content': 1 } } },
        webpush: webLink ? { fcm_options: { link: webLink } } : undefined,
      },
    };
    try {
      const res = await fetch(`${this.apiBase}/v1/projects/${encodeURIComponent(this.projectId!)}/messages:send`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return 'ok';
      const text = await res.text().catch(() => '');
      if (res.status === 401) this.cachedToken = null;
      const code = PushService.errorCode(text);
      if (code === 'UNREGISTERED' || res.status === 404 || (code === 'INVALID_ARGUMENT' && /registration token/i.test(text))) return 'invalid';
      this.logger.warn(`FCM send failed (${res.status} ${code ?? ''})`);
      return 'error';
    } catch (err) {
      this.logger.warn(`FCM send error: ${(err as Error).message}`);
      return 'error';
    }
  }

  private webLink(deepLink: string | undefined): string | undefined {
    if (!deepLink) return undefined;
    const absolute = deepLink.startsWith('/') ? `${this.webBase}${deepLink}` : deepLink;
    return absolute.startsWith('https://') ? absolute : undefined;
  }

  private static errorCode(text: string): string | undefined {
    try {
      const parsed = JSON.parse(text) as { error?: { status?: string; details?: { errorCode?: string }[] } };
      return parsed.error?.details?.find((d) => d.errorCode)?.errorCode ?? parsed.error?.status;
    } catch {
      return undefined;
    }
  }

  private async accessToken(): Promise<string> {
    if (this.cachedToken && this.cachedToken.expiresAt - 60_000 > Date.now()) return this.cachedToken.value;
    if (!this.pendingToken) {
      this.pendingToken = this.fetchAccessToken().finally(() => {
        this.pendingToken = null;
      });
    }
    return this.pendingToken;
  }

  private async fetchAccessToken(): Promise<string> {
    const account = this.account!;
    const key = await importPKCS8(account.private_key, 'RS256');
    const now = Math.floor(Date.now() / 1000);
    const assertion = await new SignJWT({ scope: FCM_SCOPE })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT', ...(account.private_key_id ? { kid: account.private_key_id } : {}) })
      .setIssuer(account.client_email)
      .setSubject(account.client_email)
      .setAudience(this.tokenUrl)
      .setIssuedAt(now)
      .setExpirationTime(now + 3600)
      .sign(key);
    const res = await fetch(this.tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Google token endpoint responded ${res.status}: ${text.slice(0, 200)}`);
    const json = JSON.parse(text) as { access_token?: string; expires_in?: number };
    if (!json.access_token) throw new Error('Google token endpoint returned no access_token');
    this.cachedToken = { value: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
    return json.access_token;
  }
}
