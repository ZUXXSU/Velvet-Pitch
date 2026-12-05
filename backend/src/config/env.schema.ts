import { z } from 'zod';

const bool = (def: boolean) =>
  z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((v) => {
      if (v === undefined || v === '') return def;
      if (typeof v === 'boolean') return v;
      return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
    });

export const UNSET_SENTINEL = '__SET_ME__';

const optStr = z
  .string()
  .optional()
  .transform((v) => (v === undefined || v.trim() === '' || v.trim() === UNSET_SENTINEL ? undefined : v));

const csv = z
  .string()
  .optional()
  .transform((v) =>
    (v ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

const int = (def: number) => z.coerce.number().int().default(def);

const pem = optStr.transform((v) => (v ? v.replace(/\\n/g, '\n') : v));

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['dev', 'test', 'staging', 'prod']).default('dev'),
    CLOUD_PROVIDER: z.enum(['aws', 'azure', 'gcp']).default('aws'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    PORT: int(8080),
    PUBLIC_API_URL: z.url().default('http://localhost:8080'),
    PUBLIC_WEB_URL: z.url().default('http://localhost:8080'),
    PUBLIC_ADMIN_URL: z.url().default('http://localhost:8080/admin'),
    CDN_URL: optStr,
    CORS_ORIGINS: csv,

    WEB_STATIC_DIR: optStr,
    ADMIN_HOSTS: csv,
    ADMIN_ALLOWED_CIDRS: csv,
    STAFF_EMAIL_DOMAINS: csv,
    JOB_NAME: optStr,
    SCHEDULER_MODE: z.enum(['internal', 'external']).default('internal'),
    GRIEVANCE_OFFICER_NAME: z.string().min(1).default('Grievance Officer, Velvet Pitch'),
    GRIEVANCE_OFFICER_EMAIL: z.string().email().default('privacy@velvetpitch.in'),
    PRIVACY_NOTICE_URL: optStr,
    SEED_ADMIN_EMAIL: optStr,
    SEED_ADMIN_NAME: optStr,
    SEED_ADMIN_PASSWORD: optStr,
    HIDE_TEST_DATA: bool(true),
    SEED_DEMO: optStr,
    SEED_DEMO_PASSWORD: optStr,
    SEED_MOCK_DIR: optStr,

    DATABASE_URL: z.string().min(1),
    DIRECT_DATABASE_URL: optStr,
    REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
    REDIS_TLS: bool(false),
    REDIS_TLS_CA: pem,
    REDIS_CLUSTER: bool(false),
    QUEUE_PREFIX: z.string().default('{velvet}'),

    STORAGE_BUCKET_PUBLIC: z.string().default('velvet-media'),
    STORAGE_BUCKET_PRIVATE: z.string().default('velvet-kyc'),
    STORAGE_SIGNED_URL_TTL: int(300),
    KMS_KEY_ID: optStr,
    KMS_KYC_KEY_ID: optStr,
    BLIND_INDEX_KEY: z.string().min(16),

    EMAIL_PROVIDER: z.enum(['ses', 'acs', 'resend', 'postmark', 'smtp']).default('smtp'),
    EMAIL_FROM: z.string().default('Velvet Pitch <no-reply@velvetpitch.com>'),
    EMAIL_API_KEY: optStr,

    JWT_PRIVATE_KEY: pem.pipe(z.string().min(40)),
    ACCESS_TOKEN_TTL_SEC: int(900),
    REFRESH_TOKEN_TTL_DAYS: int(30),
    ADMIN_SESSION_TTL_HOURS: int(12),
    GOOGLE_CLIENT_IDS: csv,
    WEBAUTHN_RP_ID: z.string().default('localhost'),
    WEBAUTHN_RP_NAME: z.string().default('Velvet Pitch Admin'),
    WEBAUTHN_ORIGINS: csv,

    RAZORPAY_KEY_ID: optStr,
    RAZORPAY_KEY_SECRET: optStr,
    RAZORPAY_WEBHOOK_SECRET: optStr,
    RAZORPAYX_ACCOUNT_NO: optStr,
    RAZORPAYX_KEY_ID: optStr,
    RAZORPAYX_KEY_SECRET: optStr,
    RAZORPAYX_WEBHOOK_SECRET: optStr,
    CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
    CASHFREE_APP_ID: optStr,
    CASHFREE_SECRET_KEY: optStr,
    CASHFREE_WEBHOOK_SECRET: optStr,
    CASHFREE_PAYOUT_CLIENT_ID: optStr,
    CASHFREE_PAYOUT_CLIENT_SECRET: optStr,
    CASHFREE_PAYOUT_PUBLIC_KEY: pem,
    CASHFREE_PG_API_VERSION: z.string().default('2025-01-01'),
    CASHFREE_VERIFICATION_CLIENT_ID: optStr,
    CASHFREE_VERIFICATION_CLIENT_SECRET: optStr,
    CASHFREE_AUTOCOLLECT_CLIENT_ID: optStr,
    CASHFREE_AUTOCOLLECT_CLIENT_SECRET: optStr,
    CASHFREE_AUTOCOLLECT_BASE: optStr,
    KYC_WEBHOOK_SECRET: optStr,
    SIGNZY_WEBHOOK_SECRET: optStr,
    IDFY_WEBHOOK_SECRET: optStr,
    SIGNZY_API_KEY: optStr,
    IDFY_ACCOUNT_ID: optStr,
    IDFY_API_KEY: optStr,
    PAYOUT_CYCLE_DAYS: z.coerce.number().int().min(15).max(30).default(21),
    PAYOUT_MAKER_CHECKER: bool(true),
    KYC_REQUIRE_AADHAAR: bool(true),
    KYC_AUTO_APPROVE: bool(false),
    INVOICE_MODEL: z.enum(['principal', 'agent']).default('principal'),
    INVOICE_SAC: z.string().default('998361'),
    INVOICE_DUE_DAYS: int(15),
    INVOICE_PREFIX: z.string().regex(/^[A-Za-z0-9]{1,8}$/).default('VP'),
    VELVET_LEGAL_NAME: optStr,
    VELVET_GSTIN: optStr,
    VELVET_PAN: optStr,
    VELVET_STATE_CODE: optStr,
    VELVET_ADDRESS: optStr,
    VELVET_BILLING_EMAIL: optStr,
    PLAYWRIGHT_CHROMIUM_PATH: optStr,
    TEMPLATES_DIR: optStr,

    META_APP_ID: optStr,
    META_APP_SECRET: optStr,
    YOUTUBE_API_KEY: optStr,
    GOOGLE_OAUTH_CLIENT_ID: optStr,
    GOOGLE_OAUTH_CLIENT_SECRET: optStr,
    INSTAGRAM_APP_ID: optStr,
    INSTAGRAM_APP_SECRET: optStr,
    INSTAGRAM_GRAPH_VERSION: z.string().default('v23.0'),
    FACEBOOK_GRAPH_VERSION: z.string().default('v23.0'),
    YOUTUBE_DAILY_QUOTA: int(9000),
    APP_SOCIAL_CALLBACK_DEEPLINK: z.string().default('velvetpitch://socials/callback'),
    SOCIAL_STATE_SECRET: optStr,
    INTEL_SCHEDULE_CRONS: bool(true),
    INTEL_POLL_BATCH: int(200),
    INTEL_POLL_CONCURRENCY: int(8),

    OTP_PROVIDER: z.enum(['msg91', 'gupshup', 'email']).default('msg91'),
    OTP_API_KEY: optStr,
    OTP_SENDER_ID: z.string().default('VELVETC'),
    OTP_WHATSAPP_TEMPLATE: z.string().default('velvet_otp'),
    OTP_SMS_TEMPLATE_ID: optStr,
    KYC_PROVIDER: z.enum(['cashfree', 'signzy', 'idfy']).default('cashfree'),
    KYC_API_KEY: optStr,
    FCM_PROJECT_ID: optStr,
    FCM_CREDENTIALS: optStr,
    APNS_KEY_ID: optStr,
    APNS_TEAM_ID: optStr,
    APNS_PRIVATE_KEY: optStr,
    APNS_BUNDLE_ID: z.string().default('com.velvetpitch.app'),
    APNS_HOST: z.url().default('https://api.push.apple.com'),
    VAPID_PUBLIC_KEY: optStr,
    VAPID_PRIVATE_KEY: optStr,
    VAPID_SUBJECT: z.string().default('mailto:support@velvetpitch.in'),

    MONTHLY_FREE_CREDITS: int(100),

    OTEL_EXPORTER_OTLP_ENDPOINT: optStr,
    OTEL_SERVICE_NAME: z.string().default('velvet-api'),
    SENTRY_DSN: optStr,
    APPLICATIONINSIGHTS_CONNECTION_STRING: optStr,
    NODE_EXTRA_CA_CERTS: optStr,
    SWAGGER_ENABLED: bool(true),

    RAZORPAY_API_BASE: z.url().default('https://api.razorpay.com'),
    RAZORPAY_CHECKOUT_URL: z.url().default('https://checkout.razorpay.com/v1/checkout.js'),
    CASHFREE_PG_BASE: optStr,
    CASHFREE_PAYOUT_BASE: optStr,
    CASHFREE_VERIFICATION_BASE: optStr,
    CASHFREE_SDK_URL: z.url().default('https://sdk.cashfree.com/js/v3/cashfree.js'),
    INSTAGRAM_OAUTH_BASE: z.url().default('https://www.instagram.com'),
    INSTAGRAM_API_BASE: z.url().default('https://api.instagram.com'),
    INSTAGRAM_GRAPH_BASE: z.url().default('https://graph.instagram.com'),
    FACEBOOK_GRAPH_BASE: z.url().default('https://graph.facebook.com'),
    GOOGLE_OAUTH_BASE: z.url().default('https://accounts.google.com'),
    GOOGLE_TOKEN_URL: z.url().default('https://oauth2.googleapis.com/token'),
    YOUTUBE_API_BASE: z.url().default('https://www.googleapis.com/youtube/v3'),
    YOUTUBE_ANALYTICS_BASE: z.url().default('https://youtubeanalytics.googleapis.com/v2'),
    MSG91_API_BASE: z.url().default('https://control.msg91.com'),
    GUPSHUP_API_BASE: z.url().default('https://api.gupshup.io'),
    GUPSHUP_SMS_API_BASE: z.url().default('https://enterprise.smsgupshup.com'),
    GUPSHUP_SMS_USER_ID: optStr,
    GUPSHUP_SMS_PASSWORD: optStr,
    RESEND_BASE_URL: z.url().default('https://api.resend.com'),
    FCM_API_BASE: z.url().default('https://fcm.googleapis.com'),
    GOOGLE_OIDC_ISSUER: z.string().default('https://accounts.google.com'),
    GOOGLE_JWKS_URL: z.url().default('https://www.googleapis.com/oauth2/v3/certs'),
    KYC_API_BASE: optStr,
    SIGNZY_API_BASE: optStr,
    IDFY_API_BASE: optStr,

    AWS_ENDPOINT_URL: optStr,
    KMS_ENDPOINT: optStr,
    SES_ENDPOINT: optStr,
    AZURE_STORAGE_CONNECTION_STRING: optStr,
    AZURE_KEYVAULT_URL: optStr,
    STORAGE_EMULATOR_HOST: optStr,
    GCP_KMS_ENDPOINT: optStr,
    GCP_TASKS_ENDPOINT: optStr,

    AWS_REGION: z.string().default('ap-south-1'),
    AZURE_CLIENT_ID: optStr,
    AZURE_DISABLE_INSTANCE_DISCOVERY: bool(false),
    AZURE_STORAGE_ACCOUNT: optStr,
    AZURE_COMMUNICATION_ENDPOINT: optStr,
    GCP_PROJECT_ID: optStr,
    GCP_SIGNER_SA_EMAIL: optStr,
    GCP_REGION: z.string().default('asia-south1'),
    GCP_KMS_KEY_RING: z.string().default('velvet'),
    S3_ENDPOINT: optStr,
    S3_FORCE_PATH_STYLE: bool(false),
    SMTP_HOST: optStr,
    SMTP_PORT: int(587),
    SMTP_SECURE: bool(false),
    SMTP_USER: optStr,
    SMTP_PASS: optStr,
  })
  .superRefine((env, ctx) => {
    const req = (key: keyof typeof env, why: string) => {
      if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: `${String(key)} is required ${why}` });
    };
    switch (env.CLOUD_PROVIDER) {
      case 'aws':
        req('AWS_REGION', 'when CLOUD_PROVIDER=aws');
        break;
      case 'azure':
        if (!env.AZURE_STORAGE_CONNECTION_STRING) req('AZURE_STORAGE_ACCOUNT', 'when CLOUD_PROVIDER=azure');
        break;
      case 'gcp':
        req('GCP_PROJECT_ID', 'when CLOUD_PROVIDER=gcp');
        break;
    }
    if (env.EMAIL_PROVIDER === 'smtp') req('SMTP_HOST', 'when EMAIL_PROVIDER=smtp');
    if (env.EMAIL_PROVIDER === 'acs') req('AZURE_COMMUNICATION_ENDPOINT', 'when EMAIL_PROVIDER=acs');
    if (env.EMAIL_PROVIDER === 'resend' || env.EMAIL_PROVIDER === 'postmark') req('EMAIL_API_KEY', `when EMAIL_PROVIDER=${env.EMAIL_PROVIDER}`);
    if (env.OTP_PROVIDER === 'msg91' || env.OTP_PROVIDER === 'gupshup') req('OTP_API_KEY', `when OTP_PROVIDER=${env.OTP_PROVIDER}`);
    if (env.APP_ENV === 'prod' && env.CORS_ORIGINS.some((o) => o.startsWith('http://'))) {
      ctx.addIssue({ code: 'custom', path: ['CORS_ORIGINS'], message: 'Plain-http CORS origins are not allowed when APP_ENV=prod' });
    }
    if (env.QUEUE_PREFIX && !/^\{.+\}$/.test(env.QUEUE_PREFIX)) {
      ctx.addIssue({ code: 'custom', path: ['QUEUE_PREFIX'], message: 'QUEUE_PREFIX must be a Redis hash tag like {velvet}' });
    }
  });

export type Env = z.infer<typeof envSchema>;

const URL_KEYS = [
  'PUBLIC_API_URL',
  'PUBLIC_WEB_URL',
  'PUBLIC_ADMIN_URL',
  'CDN_URL',
  'RAZORPAY_API_BASE',
  'RAZORPAY_CHECKOUT_URL',
  'CASHFREE_PG_BASE',
  'CASHFREE_PAYOUT_BASE',
  'CASHFREE_VERIFICATION_BASE',
  'CASHFREE_AUTOCOLLECT_BASE',
  'CASHFREE_SDK_URL',
  'INSTAGRAM_OAUTH_BASE',
  'INSTAGRAM_API_BASE',
  'INSTAGRAM_GRAPH_BASE',
  'FACEBOOK_GRAPH_BASE',
  'GOOGLE_OAUTH_BASE',
  'GOOGLE_TOKEN_URL',
  'YOUTUBE_API_BASE',
  'YOUTUBE_ANALYTICS_BASE',
  'MSG91_API_BASE',
  'GUPSHUP_API_BASE',
  'GUPSHUP_SMS_API_BASE',
  'RESEND_BASE_URL',
  'FCM_API_BASE',
  'GOOGLE_OIDC_ISSUER',
  'GOOGLE_JWKS_URL',
  'KYC_API_BASE',
  'SIGNZY_API_BASE',
  'IDFY_API_BASE',
  'AWS_ENDPOINT_URL',
  'S3_ENDPOINT',
  'KMS_ENDPOINT',
  'SES_ENDPOINT',
  'AZURE_KEYVAULT_URL',
  'AZURE_COMMUNICATION_ENDPOINT',
  'STORAGE_EMULATOR_HOST',
  'GCP_KMS_ENDPOINT',
  'GCP_TASKS_ENDPOINT',
] as const satisfies readonly (keyof Env)[];

function isPrivateHost(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal') || h === '0.0.0.0') return true;
  if (h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) return h.includes(':');
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(h);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}

export function unsetSentinelKeys(source: Record<string, string | undefined>): string[] {
  return Object.entries(source)
    .filter(([, v]) => typeof v === 'string' && v.trim() === UNSET_SENTINEL)
    .map(([k]) => k);
}

export function prodGuardIssues(env: Env, source: Record<string, string | undefined> = {}): string[] {
  if (env.APP_ENV !== 'prod') return [];
  const issues: string[] = [];
  const known = new Set(Object.keys(envSchema.shape));
  for (const key of unsetSentinelKeys(source)) {
    if (known.has(key)) issues.push(`${key} still holds ${UNSET_SENTINEL}`);
  }
  if (env.NODE_EXTRA_CA_CERTS) issues.push('NODE_EXTRA_CA_CERTS must not be set when APP_ENV=prod');
  if (env.AZURE_STORAGE_CONNECTION_STRING && /UseDevelopmentStorage|127\.0\.0\.1|localhost/i.test(env.AZURE_STORAGE_CONNECTION_STRING)) {
    issues.push('AZURE_STORAGE_CONNECTION_STRING points at an emulator');
  }
  for (const key of URL_KEYS) {
    const raw = env[key];
    if (!raw) continue;
    let url: URL;
    try {
      url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch {
      issues.push(`${key} is not a valid URL`);
      continue;
    }
    if (url.protocol !== 'https:') issues.push(`${key} must use https when APP_ENV=prod`);
    if (isPrivateHost(url.hostname)) issues.push(`${key} must not point to a loopback/private host when APP_ENV=prod`);
  }
  return issues;
}
