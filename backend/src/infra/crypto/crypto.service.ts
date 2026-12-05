import { Injectable } from '@nestjs/common';
import { createCipheriv, createDecipheriv, createHash, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto';
import { ConfigService } from '../../config/config.service.js';
import { KmsService, type KmsProviderName } from '../cloud/kms/kms.service.js';

interface Envelope {
  v: 1;
  kms: KmsProviderName;
  keyId: string;
  wdek: string;
  iv: string;
  tag: string;
  ct: string;
}

const PREFIX = 'hx1:';
const DEK_MAX_AGE_MS = 60 * 60 * 1000;
const DEK_MAX_USES = 50_000;
const UNWRAP_CACHE_MAX = 1_000;

@Injectable()
export class CryptoService {
  private current: { plaintext: Buffer; wrapped: string; keyId: string; provider: KmsProviderName; createdAt: number; uses: number } | null =
    null;
  private pendingDek: Promise<void> | null = null;
  private readonly unwrapCache = new Map<string, Buffer>();
  private readonly indexKey: Buffer;
  private readonly otpKey: Buffer;

  constructor(
    private readonly kms: KmsService,
    config: ConfigService,
  ) {
    const raw = config.get('BLIND_INDEX_KEY');
    const decoded = Buffer.from(raw, 'base64');
    this.indexKey = decoded.length >= 32 && /^[A-Za-z0-9+/=_-]+$/.test(raw) ? decoded : Buffer.from(raw, 'utf8');
    this.otpKey = Buffer.from(hkdfSync('sha256', this.indexKey, Buffer.alloc(0), Buffer.from('velvet:otp:v1'), 32));
  }

  async encrypt(plain: string): Promise<string> {
    const dek = await this.currentDek();
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', dek.plaintext, iv);
    const ct = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    const env: Envelope = {
      v: 1,
      kms: dek.provider,
      keyId: dek.keyId,
      wdek: dek.wrapped,
      iv: iv.toString('base64'),
      tag: tag.toString('base64'),
      ct: ct.toString('base64'),
    };
    return PREFIX + Buffer.from(JSON.stringify(env), 'utf8').toString('base64url');
  }

  async decrypt(cipher: string): Promise<string> {
    if (!cipher.startsWith(PREFIX)) throw new Error('Unsupported ciphertext format');
    const env = JSON.parse(Buffer.from(cipher.slice(PREFIX.length), 'base64url').toString('utf8')) as Envelope;
    if (env.v !== 1) throw new Error(`Unsupported envelope version ${String(env.v)}`);
    const key = await this.unwrap(env.wdek, env.keyId);
    const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(env.iv, 'base64'));
    decipher.setAuthTag(Buffer.from(env.tag, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(env.ct, 'base64')), decipher.final()]).toString('utf8');
  }

  async encryptNullable(plain: string | null | undefined): Promise<string | null> {
    return plain === null || plain === undefined || plain === '' ? null : this.encrypt(plain);
  }

  async decryptNullable(cipher: string | null | undefined): Promise<string | null> {
    return cipher ? this.decrypt(cipher) : null;
  }

  async encryptJson(value: unknown): Promise<string> {
    return this.encrypt(JSON.stringify(value));
  }

  async decryptJson<T>(cipher: string): Promise<T> {
    return JSON.parse(await this.decrypt(cipher)) as T;
  }

  isCiphertext(value: unknown): value is string {
    return typeof value === 'string' && value.startsWith(PREFIX);
  }

  blindIndex(value: string): string {
    return createHmac('sha256', this.indexKey).update(value.trim().toLowerCase(), 'utf8').digest('base64url');
  }

  blindIndexEmail(email: string): string {
    return this.blindIndex(email);
  }

  blindIndexPhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    return this.blindIndex(`+91${digits.slice(-10)}`);
  }

  hashOtp(challengeId: string, code: string): string {
    return createHmac('sha256', this.otpKey).update(`${challengeId}:${code}`, 'utf8').digest('base64url');
  }

  sha256(value: string | Buffer): string {
    return createHash('sha256').update(value).digest('hex');
  }

  randomToken(bytes = 32): string {
    return randomBytes(bytes).toString('base64url');
  }

  randomDigits(length = 6): string {
    let out = '';
    while (out.length < length) {
      const b = randomBytes(1)[0]!;
      if (b < 250) out += String(b % 10);
    }
    return out;
  }

  safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }

  private async currentDek() {
    const now = Date.now();
    const cur = this.current;
    if (cur && now - cur.createdAt < DEK_MAX_AGE_MS && cur.uses < DEK_MAX_USES) {
      cur.uses++;
      return cur;
    }
    if (!this.pendingDek) {
      this.pendingDek = (async () => {
        const dk = await this.kms.generateDataKey();
        this.current = { ...dk, createdAt: Date.now(), uses: 0 };
        this.cacheUnwrapped(dk.wrapped, dk.plaintext);
      })().finally(() => {
        this.pendingDek = null;
      });
    }
    await this.pendingDek;
    const fresh = this.current!;
    fresh.uses++;
    return fresh;
  }

  private async unwrap(wrapped: string, keyId: string): Promise<Buffer> {
    const hit = this.unwrapCache.get(wrapped);
    if (hit) {
      this.unwrapCache.delete(wrapped);
      this.unwrapCache.set(wrapped, hit);
      return hit;
    }
    const key = await this.kms.decryptDataKey(wrapped, keyId);
    this.cacheUnwrapped(wrapped, key);
    return key;
  }

  private cacheUnwrapped(wrapped: string, key: Buffer) {
    this.unwrapCache.set(wrapped, key);
    if (this.unwrapCache.size > UNWRAP_CACHE_MAX) {
      const oldest = this.unwrapCache.keys().next().value;
      if (oldest !== undefined) this.unwrapCache.delete(oldest);
    }
  }
}
