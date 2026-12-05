import { Injectable, Logger } from '@nestjs/common';
import { connect } from 'node:http2';
import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, type KeyObject } from 'node:crypto';
import { importPKCS8, SignJWT } from 'jose';
import { ConfigService } from '../../config/config.service.js';
import { PushService, type PushMessage } from '../../infra/push/push.service.js';

export type ProviderName = 'apns' | 'fcm' | 'webpush' | 'log';
export type SendOutcome = 'ok' | 'invalid' | 'error';

export interface DeviceTarget {
  provider: string;
  token: string;
  p256dh?: string | null;
  auth?: string | null;
}

export interface PushProvider {
  readonly name: ProviderName;
  configured(): boolean;
  send(device: DeviceTarget, msg: PushMessage): Promise<SendOutcome>;
}

function pem(raw: string): string {
  const text = raw.includes('BEGIN') ? raw : Buffer.from(raw, 'base64').toString('utf8');
  return text.replace(/\\n/g, '\n');
}

function b64u(buf: Buffer): string {
  return buf.toString('base64url');
}

@Injectable()
export class ApnsProvider implements PushProvider {
  readonly name = 'apns' as const;
  private readonly logger = new Logger(ApnsProvider.name);
  private jwt: { value: string; at: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  configured(): boolean {
    return Boolean(this.config.get('APNS_KEY_ID') && this.config.get('APNS_TEAM_ID') && this.config.get('APNS_PRIVATE_KEY'));
  }

  private async token(): Promise<string> {
    if (this.jwt && Date.now() - this.jwt.at < 50 * 60_000) return this.jwt.value;
    const key = await importPKCS8(pem(this.config.get('APNS_PRIVATE_KEY')!), 'ES256');
    const value = await new SignJWT({})
      .setProtectedHeader({ alg: 'ES256', kid: this.config.get('APNS_KEY_ID')! })
      .setIssuer(this.config.get('APNS_TEAM_ID')!)
      .setIssuedAt()
      .sign(key);
    this.jwt = { value, at: Date.now() };
    return value;
  }

  async send(device: DeviceTarget, msg: PushMessage): Promise<SendOutcome> {
    const payload = JSON.stringify({ aps: { alert: { title: msg.title, body: msg.body }, sound: 'default', 'mutable-content': 1 }, ...(msg.data ?? {}), ...(msg.deepLink ? { deepLink: msg.deepLink } : {}) });
    const auth = await this.token();
    return new Promise<SendOutcome>((resolve) => {
      const client = connect(this.config.get('APNS_HOST'));
      const done = (o: SendOutcome) => {
        client.close();
        resolve(o);
      };
      client.on('error', (err) => {
        this.logger.warn(`APNs connection error: ${err.message}`);
        done('error');
      });
      const req = client.request({
        ':method': 'POST',
        ':path': `/3/device/${device.token}`,
        authorization: `bearer ${auth}`,
        'apns-topic': this.config.get('APNS_BUNDLE_ID'),
        'apns-push-type': 'alert',
        'apns-priority': '10',
        'content-type': 'application/json',
      });
      req.setTimeout(10_000, () => {
        req.close();
        done('error');
      });
      let status = 0;
      let body = '';
      req.on('response', (h) => (status = Number(h[':status'] ?? 0)));
      req.on('data', (c: Buffer) => (body += c.toString()));
      req.on('end', () => {
        if (status === 200) return done('ok');
        if (status === 410 || /BadDeviceToken|Unregistered|DeviceTokenNotForTopic/.test(body)) return done('invalid');
        if (status === 403) this.jwt = null;
        this.logger.warn(`APNs send failed (${status} ${body.slice(0, 120)})`);
        done('error');
      });
      req.on('error', () => done('error'));
      req.end(payload);
    });
  }
}

@Injectable()
export class FcmProvider implements PushProvider {
  readonly name = 'fcm' as const;
  constructor(private readonly push: PushService) {}

  configured(): boolean {
    return this.push.isConfigured();
  }

  send(device: DeviceTarget, msg: PushMessage): Promise<SendOutcome> {
    return this.push.sendFcmToken(device.token, msg);
  }
}

export function encryptWebPush(payload: Buffer, p256dh: string, authSecret: string): Buffer {
  const uaPublic = Buffer.from(p256dh, 'base64url');
  const auth = Buffer.from(authSecret, 'base64url');
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();
  const shared = ecdh.computeSecret(uaPublic);
  const keyInfo = Buffer.concat([Buffer.from('WebPush: info\0'), uaPublic, asPublic]);
  const ikm = Buffer.from(hkdfSync('sha256', shared, auth, keyInfo, 32));
  const salt = randomBytes(16);
  const cek = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = createCipheriv('aes-128-gcm', cek, nonce);
  const body = Buffer.concat([cipher.update(Buffer.concat([payload, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, body]);
}

@Injectable()
export class WebPushProvider implements PushProvider {
  readonly name = 'webpush' as const;
  private readonly logger = new Logger(WebPushProvider.name);
  private key: KeyObject | null = null;

  constructor(private readonly config: ConfigService) {}

  configured(): boolean {
    return Boolean(this.config.get('VAPID_PUBLIC_KEY') && this.config.get('VAPID_PRIVATE_KEY'));
  }

  private signingKey(): KeyObject {
    if (this.key) return this.key;
    const pub = Buffer.from(this.config.get('VAPID_PUBLIC_KEY')!, 'base64url');
    this.key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: this.config.get('VAPID_PRIVATE_KEY')!, x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
    return this.key;
  }

  async send(device: DeviceTarget, msg: PushMessage): Promise<SendOutcome> {
    if (!device.p256dh || !device.auth) return 'invalid';
    const url = new URL(device.token);
    const jwt = await new SignJWT({ sub: this.config.get('VAPID_SUBJECT') })
      .setProtectedHeader({ alg: 'ES256', typ: 'JWT' })
      .setAudience(url.origin)
      .setExpirationTime(Math.floor(Date.now() / 1000) + 12 * 3600)
      .sign(this.signingKey());
    const body = encryptWebPush(Buffer.from(JSON.stringify({ title: msg.title, body: msg.body, deepLink: msg.deepLink, data: msg.data ?? {} })), device.p256dh, device.auth);
    try {
      const res = await fetch(device.token, {
        method: 'POST',
        headers: { Authorization: `vapid t=${jwt}, k=${this.config.get('VAPID_PUBLIC_KEY')}`, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) return 'ok';
      if (res.status === 404 || res.status === 410) return 'invalid';
      this.logger.warn(`Web push failed (${res.status})`);
      return 'error';
    } catch (err) {
      this.logger.warn(`Web push error: ${(err as Error).message}`);
      return 'error';
    }
  }
}

@Injectable()
export class LogProvider implements PushProvider {
  readonly name = 'log' as const;
  private readonly logger = new Logger('PushLog');

  configured(): boolean {
    return true;
  }

  async send(device: DeviceTarget, msg: PushMessage): Promise<SendOutcome> {
    this.logger.log(`[${device.provider}] ${msg.title} — ${msg.body}${msg.deepLink ? ` → ${msg.deepLink}` : ''}`);
    return 'ok';
  }
}
