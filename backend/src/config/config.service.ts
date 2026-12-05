import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { envSchema, prodGuardIssues, type Env } from './env.schema.js';

@Injectable()
export class ConfigService {
  private static cached: Env | undefined;
  readonly env: Env;

  constructor() {
    this.env = ConfigService.load();
  }

  static fromEnv(): ConfigService {
    return new ConfigService();
  }

  static load(source: NodeJS.ProcessEnv = process.env): Env {
    if (ConfigService.cached && source === process.env) return ConfigService.cached;
    const cleaned = Object.fromEntries(Object.entries(source).map(([k, v]) => [k, v?.trim() === '__SET_ME__' ? undefined : v]));
    const parsed = envSchema.safeParse(cleaned);
    if (!parsed.success) {
      const details = z.prettifyError(parsed.error);
      throw new Error(`Invalid environment configuration:\n${details}`);
    }
    const guard = prodGuardIssues(
      { ...parsed.data, NODE_EXTRA_CA_CERTS: parsed.data.NODE_EXTRA_CA_CERTS ?? source.NODE_EXTRA_CA_CERTS },
      source as Record<string, string | undefined>,
    );
    if (guard.length) throw new Error(`Invalid production configuration:\n${guard.map((g) => `  - ${g}`).join('\n')}`);
    if (source === process.env) ConfigService.cached = parsed.data;
    return parsed.data;
  }

  get<K extends keyof Env>(key: K): Env[K] {
    return this.env[key];
  }

  get isProd(): boolean {
    return this.env.APP_ENV === 'prod';
  }

  get isDev(): boolean {
    return this.env.APP_ENV === 'dev' || this.env.APP_ENV === 'test';
  }

  get isTest(): boolean {
    return this.env.NODE_ENV === 'test' || this.env.APP_ENV === 'test';
  }

  get allowedOrigins(): string[] {
    const set = new Set<string>();
    for (const u of [this.env.PUBLIC_WEB_URL, this.env.PUBLIC_ADMIN_URL, this.env.PUBLIC_API_URL]) {
      try {
        set.add(new URL(u).origin);
      } catch {
      }
    }
    for (const o of this.env.CORS_ORIGINS) set.add(o.replace(/\/$/, ''));
    return [...set];
  }

  get webauthnOrigins(): string[] {
    return this.env.WEBAUTHN_ORIGINS.length ? this.env.WEBAUTHN_ORIGINS : [new URL(this.env.PUBLIC_ADMIN_URL).origin];
  }

  get razorpayConfigured(): boolean {
    return Boolean(this.env.RAZORPAY_KEY_ID && this.env.RAZORPAY_KEY_SECRET);
  }

  get razorpayXConfigured(): boolean {
    return Boolean(this.env.RAZORPAYX_ACCOUNT_NO && (this.env.RAZORPAYX_KEY_ID ?? this.env.RAZORPAY_KEY_ID));
  }

  get cashfreePgConfigured(): boolean {
    return Boolean(this.env.CASHFREE_APP_ID && this.env.CASHFREE_SECRET_KEY);
  }

  get cashfreePayoutsConfigured(): boolean {
    return Boolean(this.env.CASHFREE_PAYOUT_CLIENT_ID && this.env.CASHFREE_PAYOUT_CLIENT_SECRET);
  }

  private cashfreeBase(kind: 'pg' | 'payout' | 'verification'): string {
    const host = this.env.CASHFREE_ENV === 'production' ? 'https://api.cashfree.com' : 'https://sandbox.cashfree.com';
    return `${host}/${kind}`;
  }

  get cashfreePgBase(): string {
    return this.env.CASHFREE_PG_BASE ?? this.cashfreeBase('pg');
  }

  get cashfreePayoutBase(): string {
    return this.env.CASHFREE_PAYOUT_BASE ?? this.cashfreeBase('payout');
  }

  get cashfreeVerificationBase(): string {
    return this.env.CASHFREE_VERIFICATION_BASE ?? this.cashfreeBase('verification');
  }

  get kmsKeyId(): string {
    return this.env.KMS_KEY_ID ?? this.defaultKmsKey('pii');
  }

  get kmsKycKeyId(): string {
    return this.env.KMS_KYC_KEY_ID ?? this.defaultKmsKey('kyc');
  }

  private defaultKmsKey(kind: 'pii' | 'kyc'): string {
    switch (this.env.CLOUD_PROVIDER) {
      case 'aws':
        return `alias/velvet-${kind}`;
      case 'azure':
        return kind === 'pii' ? 'velvet-kek' : 'velvet-kyc-kek';
      case 'gcp':
        return `projects/${this.env.GCP_PROJECT_ID ?? ''}/locations/${this.env.GCP_REGION}/keyRings/${this.env.GCP_KMS_KEY_RING}/cryptoKeys/${kind === 'pii' ? 'pii-kek' : 'kyc-kek'}`;
    }
  }

  awsEndpoint(service: 's3' | 'kms' | 'ses'): string | undefined {
    const specific = service === 's3' ? this.env.S3_ENDPOINT : service === 'kms' ? this.env.KMS_ENDPOINT : this.env.SES_ENDPOINT;
    return specific ?? this.env.AWS_ENDPOINT_URL;
  }

  gcpEndpoint(service: 'kms' | 'tasks'): { host: string; port: number; insecure: boolean } | undefined {
    const raw = service === 'kms' ? this.env.GCP_KMS_ENDPOINT : this.env.GCP_TASKS_ENDPOINT;
    if (!raw) return undefined;
    const u = new URL(/^https?:\/\//.test(raw) ? raw : `https://${raw}`);
    return { host: u.hostname, port: u.port ? Number(u.port) : u.protocol === 'http:' ? 80 : 443, insecure: u.protocol === 'http:' };
  }

  get azureCredentialOptions(): { managedIdentityClientId?: string; disableInstanceDiscovery?: boolean } {
    return {
      ...(this.env.AZURE_CLIENT_ID ? { managedIdentityClientId: this.env.AZURE_CLIENT_ID } : {}),
      ...(this.env.AZURE_DISABLE_INSTANCE_DISCOVERY ? { disableInstanceDiscovery: true } : {}),
    };
  }

  get fcmConfigured(): boolean {
    return Boolean(this.env.FCM_PROJECT_ID && this.env.FCM_CREDENTIALS);
  }
}
