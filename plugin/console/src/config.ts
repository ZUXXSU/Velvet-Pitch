import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type HttpMethod = 'GET' | 'POST' | 'DELETE';

export interface Action {
  method: HttpMethod;
  path: string;
}

export type EmulatorGroup = 'mock' | 'cloud' | 'mail' | 'obs';

export interface EmulatorDef {
  id: string;
  label: string;
  group: EmulatorGroup;
  description: string;
  services: string[];
  internalUrl: string;
  adminUrl: string;
  publicUrl: string;
  inspectorUrl: string;
  embeddable: boolean;
  health: Action;
  reset?: Action;
  snapshot?: Action;
  restore?: Action;
  scenarios?: Action;
  scenarioSet?: Action;
  scenarioClear?: Action;
  clock?: Action;
}

export interface PresetStep {
  emulator: string;
  scenario: { id: string; target?: string; params?: Record<string, unknown>; times?: number };
}

export interface Preset {
  id: string;
  label: string;
  description: string;
  clearFirst?: boolean;
  steps: PresetStep[];
}

export interface ConsoleConfig {
  port: number;
  host: string;
  appEnv: string;
  dataDir: string;
  publicDir: string;
  capacity: number;
  requestTimeoutMs: number;
  emulators: EmulatorDef[];
  presets: Preset[];
}

const ALLOWED_ENVS = ['local', 'test'];

function env(name: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v.trim() === '' ? undefined : v.trim();
}

function num(name: string, fallback: number): number {
  const v = Number(env(name));
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

function trim(u: string): string {
  return u.replace(/\/+$/, '');
}

function envKey(id: string): string {
  return id.toUpperCase().replace(/[^A-Z0-9]+/g, '_');
}

function shared(prefix = '/__admin'): Pick<EmulatorDef, 'health' | 'reset' | 'snapshot' | 'restore' | 'scenarios' | 'scenarioSet' | 'scenarioClear' | 'clock'> {
  return {
    health: { method: 'GET', path: `${prefix}/health` },
    reset: { method: 'POST', path: `${prefix}/reset` },
    snapshot: { method: 'GET', path: `${prefix}/snapshot` },
    restore: { method: 'POST', path: `${prefix}/restore` },
    scenarios: { method: 'GET', path: `${prefix}/scenarios` },
    scenarioSet: { method: 'POST', path: `${prefix}/scenario` },
    scenarioClear: { method: 'DELETE', path: `${prefix}/scenario` },
    clock: { method: 'POST', path: `${prefix}/clock` },
  };
}

function defaults(): EmulatorDef[] {
  return [
    {
      id: 'payments',
      label: 'Payments',
      group: 'mock',
      description: 'Razorpay, RazorpayX, Cashfree PG, Payouts and Secure ID',
      services: ['payments', 'razorpay', 'razorpayx', 'cashfree'],
      internalUrl: 'http://payments:4010',
      adminUrl: 'http://payments:4011',
      publicUrl: 'http://localhost:4010',
      inspectorUrl: 'http://localhost:4011/',
      embeddable: true,
      ...shared('/_admin'),
      scenarios: { method: 'GET', path: '/_admin/scenario' },
    },
    {
      id: 'social',
      label: 'Social',
      group: 'mock',
      description: 'Instagram, Facebook Graph, Google OAuth and OIDC, YouTube Data and Analytics',
      services: ['social'],
      internalUrl: 'http://social:4600',
      adminUrl: 'http://social:4600',
      publicUrl: 'http://localhost:4600',
      inspectorUrl: 'http://localhost:4600/',
      embeddable: true,
      ...shared(),
      health: { method: 'GET', path: '/healthz' },
      scenarios: { method: 'GET', path: '/__admin/scenario' },
    },
    {
      id: 'messaging',
      label: 'Messaging',
      group: 'mock',
      description: 'MSG91, Gupshup SMS and WhatsApp, Meta WhatsApp Cloud API and the Resend shim',
      services: ['messaging'],
      internalUrl: 'http://messaging:4700',
      adminUrl: 'http://messaging:4700',
      publicUrl: 'http://localhost:4700',
      inspectorUrl: 'http://localhost:4700/',
      embeddable: true,
      ...shared(),
    },
    {
      id: 'push',
      label: 'Push',
      group: 'mock',
      description: 'FCM HTTP v1 and the Google token endpoint',
      services: ['push'],
      internalUrl: 'http://push:4710',
      adminUrl: 'http://push:4710',
      publicUrl: 'http://localhost:4710',
      inspectorUrl: 'http://localhost:4710/',
      embeddable: true,
      ...shared(),
    },
    {
      id: 'kyc',
      label: 'KYC',
      group: 'mock',
      description: 'Signzy and IDfy verification APIs',
      services: ['kyc'],
      internalUrl: 'http://kyc:4720',
      adminUrl: 'http://kyc:4720',
      publicUrl: 'http://localhost:4720',
      inspectorUrl: 'http://localhost:4720/',
      embeddable: true,
      ...shared(),
    },
    {
      id: 'token-router',
      label: 'Google token',
      group: 'mock',
      description: 'Routes GOOGLE_TOKEN_URL: JWT-bearer grants to push, OAuth code and refresh grants to social',
      services: ['token-router'],
      internalUrl: 'http://google-token-router:4609',
      adminUrl: 'http://google-token-router:4609',
      publicUrl: 'http://localhost:4609',
      inspectorUrl: 'http://localhost:4609/healthz',
      embeddable: false,
      health: { method: 'GET', path: '/healthz' },
    },
    {
      id: 'mailpit',
      label: 'Mailpit',
      group: 'mail',
      description: 'SMTP capture for every email provider',
      services: ['mailpit'],
      internalUrl: 'http://mailpit:8025',
      adminUrl: 'http://mailpit:8025',
      publicUrl: 'http://localhost:8025',
      inspectorUrl: 'http://localhost:8025/',
      embeddable: true,
      health: { method: 'GET', path: '/readyz' },
      reset: { method: 'DELETE', path: '/api/v1/messages' },
    },
    {
      id: 'floci-aws',
      label: 'Floci AWS',
      group: 'cloud',
      description: 'S3, KMS, SES, Secrets Manager',
      services: ['floci-aws'],
      internalUrl: 'http://floci-aws:4566',
      adminUrl: 'http://floci-aws:4566',
      publicUrl: 'http://localhost:4566',
      inspectorUrl: 'http://localhost:4566/_floci/ui',
      embeddable: true,
      health: { method: 'GET', path: '/_floci/init' },
      reset: { method: 'POST', path: '/_floci/state/reset' },
    },
    {
      id: 'floci-az',
      label: 'Floci Azure',
      group: 'cloud',
      description: 'Blob Storage, Key Vault, Communication Email, Entra',
      services: ['floci-az', 'az-mail-forwarder'],
      internalUrl: 'https://floci-az:4577',
      adminUrl: 'https://floci-az:4577',
      publicUrl: 'https://localhost:4577',
      inspectorUrl: 'https://localhost:4577/_floci/ui',
      embeddable: false,
      health: { method: 'GET', path: '/devstoreaccount1?comp=list' },
    },
    {
      id: 'floci-gcp',
      label: 'Floci GCP',
      group: 'cloud',
      description: 'Cloud Storage, Cloud KMS, Secret Manager, Pub/Sub, Cloud Tasks',
      services: ['floci-gcp'],
      internalUrl: 'http://floci-gcp:4588',
      adminUrl: 'http://floci-gcp:4588',
      publicUrl: 'http://localhost:4588',
      inspectorUrl: 'http://localhost:4588/_floci/ui',
      embeddable: true,
      health: { method: 'GET', path: '/_floci/health' },
      reset: { method: 'POST', path: '/_floci/state/reset' },
    },
    {
      id: 'glitchtip',
      label: 'GlitchTip',
      group: 'obs',
      description: 'Sentry-compatible error tracking (obs profile)',
      services: ['glitchtip'],
      internalUrl: 'http://glitchtip:8000',
      adminUrl: 'http://glitchtip:8000',
      publicUrl: 'http://localhost:8030',
      inspectorUrl: 'http://localhost:8030/',
      embeddable: false,
      health: { method: 'GET', path: '/_health/' },
    },
  ];
}

function applyEnv(def: EmulatorDef): EmulatorDef {
  const k = envKey(def.id);
  const internalUrl = trim(env(`CONSOLE_${k}_URL`) ?? def.internalUrl);
  const adminUrl = trim(env(`CONSOLE_${k}_ADMIN_URL`) ?? (env(`CONSOLE_${k}_URL`) && def.adminUrl === def.internalUrl ? internalUrl : def.adminUrl));
  const publicUrl = trim(env(`CONSOLE_${k}_PUBLIC_URL`) ?? def.publicUrl);
  const inspectorUrl = env(`CONSOLE_${k}_INSPECTOR_URL`) ?? def.inspectorUrl;
  return { ...def, internalUrl, adminUrl, publicUrl, inspectorUrl };
}

function applyJsonPatch(defs: EmulatorDef[]): EmulatorDef[] {
  const raw = env('CONSOLE_EMULATORS');
  if (!raw) return defs;
  let patches: Array<Partial<EmulatorDef> & { id: string }>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    patches = Array.isArray(parsed) ? (parsed as Array<Partial<EmulatorDef> & { id: string }>) : [];
  } catch {
    process.stderr.write('[console] CONSOLE_EMULATORS is not valid JSON, ignoring\n');
    return defs;
  }
  const out = [...defs];
  for (const p of patches) {
    if (!p || typeof p.id !== 'string') continue;
    const i = out.findIndex((d) => d.id === p.id);
    if (i >= 0) out[i] = { ...out[i], ...p } as EmulatorDef;
    else if (p.internalUrl && p.health) {
      out.push({
        label: p.id,
        group: 'mock',
        description: '',
        services: [p.id],
        adminUrl: p.internalUrl,
        publicUrl: p.internalUrl,
        inspectorUrl: p.internalUrl,
        embeddable: false,
        ...p,
      } as EmulatorDef);
    }
  }
  return out;
}

function loadPresets(file: string): Preset[] {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as unknown;
    return Array.isArray(parsed) ? (parsed as Preset[]) : [];
  } catch {
    return [];
  }
}

export function loadConfig(): ConsoleConfig {
  const appEnv = (env('APP_ENV') ?? '').toLowerCase();
  if (!ALLOWED_ENVS.includes(appEnv)) {
    process.stderr.write(`[console] refusing to start: APP_ENV must be one of ${ALLOWED_ENVS.join('|')} (got "${appEnv || 'unset'}")\n`);
    process.exit(78);
  }
  const root = resolve(import.meta.dirname, '..');
  const disabled = new Set((env('CONSOLE_DISABLE') ?? '').split(',').map((s) => s.trim()).filter(Boolean));
  const emulators = applyJsonPatch(defaults().map(applyEnv)).filter((d) => !disabled.has(d.id));
  return {
    port: num('PORT', 4800),
    host: env('HOST') ?? '0.0.0.0',
    appEnv,
    dataDir: resolve(env('CONSOLE_DATA_DIR') ?? resolve(root, 'data')),
    publicDir: resolve(root, 'public'),
    capacity: num('CONSOLE_CAPACITY', 10000),
    requestTimeoutMs: num('CONSOLE_REQUEST_TIMEOUT_MS', 4000),
    emulators,
    presets: loadPresets(env('CONSOLE_PRESETS_FILE') ?? resolve(root, 'presets.json')),
  };
}
