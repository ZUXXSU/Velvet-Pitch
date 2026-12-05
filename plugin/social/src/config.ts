import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const env = process.env;

const appEnv = (env.APP_ENV ?? '').trim().toLowerCase();
if (appEnv !== 'local' && appEnv !== 'test') {
  process.stderr.write(`[social] refusing to start: APP_ENV must be one of local|test (got "${appEnv || 'unset'}")\n`);
  process.exit(78);
}
const here = dirname(fileURLToPath(import.meta.url));

function str(key: string, fallback: string): string {
  const v = env[key];
  return v === undefined || v === '' ? fallback : v;
}

function int(key: string, fallback: number): number {
  const v = Number(env[key]);
  return Number.isFinite(v) && env[key] !== '' && env[key] !== undefined ? v : fallback;
}

function bool(key: string, fallback: boolean): boolean {
  const v = env[key];
  if (v === undefined || v === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

function list(key: string, fallback: string[]): string[] {
  const v = env[key];
  if (v === undefined || v.trim() === '') return fallback;
  return v
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export interface ClientCred {
  id: string;
  secret: string;
}

function clients(key: string, fallback: string): ClientCred[] {
  return list(key, [fallback]).map((pair) => {
    const idx = pair.indexOf(':');
    return idx < 0 ? { id: pair, secret: '' } : { id: pair.slice(0, idx), secret: pair.slice(idx + 1) };
  });
}

function seedDir(): string {
  const primary = str('SOCIAL_SEED_DIR', '/seed');
  if (existsSync(resolve(primary, 'creators.json'))) return primary;
  return resolve(here, '../seed');
}

const igClients = clients('SOCIAL_IG_CLIENTS', 'plugin-ig-app:plugin-ig-secret');
const portBase = int('SOCIAL_PORT_BASE', 4600);

export const config = {
  seed: str('SOCIAL_SEED', 'velvet'),
  seedDir: seedDir(),
  publicDir: resolve(here, '../public'),
  bindHost: str('SOCIAL_BIND', '0.0.0.0'),
  portBase,
  clockMode: str('SOCIAL_CLOCK', 'virtual') === 'real' ? ('real' as const) : ('virtual' as const),
  clockStart: str('SOCIAL_CLOCK_START', ''),
  timeScale: int('SOCIAL_TIME_SCALE', 1),
  stateMode: str('SOCIAL_STATE', 'snapshot') === 'memory' ? ('memory' as const) : ('snapshot' as const),
  stateFile: str('SOCIAL_STATE_FILE', resolve(here, '../.data/social-state.json')),
  strict: bool('SOCIAL_STRICT', true),
  ytQuota: int('SOCIAL_YT_QUOTA', 10000),
  ytKeys: list('SOCIAL_YT_KEYS', ['plugin-yt-key']),
  bucCallsPerHour: int('SOCIAL_BUC_CALLS_PER_HOUR', 4800),
  appCallsPerHour: int('SOCIAL_APP_CALLS_PER_HOUR', 5000),
  igClients,
  fbClients: clients('SOCIAL_FB_CLIENTS', 'plugin-fb-app:plugin-fb-secret'),
  googleClients: clients('SOCIAL_GOOGLE_CLIENTS', 'plugin-google-client:plugin-google-secret'),
  googleAudiences: list('SOCIAL_GOOGLE_AUDIENCES', []),
  redirectAllow: list('SOCIAL_REDIRECT_URIS', [
    'http://localhost:8080/*',
    'http://127.0.0.1:8080/*',
    'http://10.0.2.2:8080/*',
    'http://localhost:3000/*',
    'http://localhost:5173/*',
    'http://api:8080/*',
    'velvetpitch://*',
    'https://developers.google.com/oauthplayground',
  ]),
  appSecret: str('SOCIAL_APP_SECRET', igClients[0]?.secret ?? 'plugin-ig-secret'),
  webhookBase: str('SOCIAL_BACKEND_WEBHOOK_BASE', 'http://api:8080/v1/webhooks').replace(/\/+$/, ''),
  webhookDeauthPath: str('SOCIAL_WEBHOOK_DEAUTH_PATH', '/meta/deauthorize'),
  webhookDeletionPath: str('SOCIAL_WEBHOOK_DELETION_PATH', '/meta/data-deletion'),
  consoleUrl: str('SOCIAL_CONSOLE_URL', ''),
  googleIssuer: str('SOCIAL_GOOGLE_ISSUER', 'https://accounts.google.com'),
  upstreamJwks: env['SOCIAL_GOOGLE_UPSTREAM_JWKS'] ?? 'https://www.googleapis.com/oauth2/v3/certs',
  insightsLagMin: int('SOCIAL_INSIGHTS_LAG_MIN', 0),
  ytaLagDays: int('SOCIAL_YTA_LAG_DAYS', 2),
  houseToken: str('SOCIAL_FB_HOUSE_TOKEN', 'EAAVelvetPluginHouseLongLivedToken'),
  publicAccounts: int('SOCIAL_PUBLIC_ACCOUNTS', 200),
  requestLogSize: int('SOCIAL_REQUEST_LOG_SIZE', 500),
  snapshotIntervalMs: int('SOCIAL_SNAPSHOT_INTERVAL_MS', 5000),
  logLevel: str('SOCIAL_LOG_LEVEL', 'info'),
};

export type Config = typeof config;

export function igClient(id: string | undefined): ClientCred | undefined {
  return config.igClients.find((c) => c.id === id);
}

export function fbClient(id: string | undefined): ClientCred | undefined {
  return config.fbClients.find((c) => c.id === id) ?? config.igClients.find((c) => c.id === id);
}

export function googleClient(id: string | undefined): ClientCred | undefined {
  return config.googleClients.find((c) => c.id === id);
}

export function redirectAllowed(uri: string): boolean {
  if (!config.strict) return /^[a-z][a-z0-9+.-]*:/i.test(uri);
  return config.redirectAllow.some((rule) => (rule.endsWith('*') ? uri.startsWith(rule.slice(0, -1)) : uri === rule));
}
