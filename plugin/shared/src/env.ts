export const ALLOWED_APP_ENVS = ['local', 'test'] as const;
export type PluginAppEnv = (typeof ALLOWED_APP_ENVS)[number];

export function assertLocalEnv(service: string): PluginAppEnv {
  const raw = (process.env.APP_ENV ?? '').trim().toLowerCase();
  if (!(ALLOWED_APP_ENVS as readonly string[]).includes(raw)) {
    process.stderr.write(`[${service}] refusing to start: APP_ENV must be one of ${ALLOWED_APP_ENVS.join('|')} (got "${raw || 'unset'}")\n`);
    process.exit(78);
  }
  return raw as PluginAppEnv;
}

export function envStr(name: string, fallback: string): string;
export function envStr(name: string, fallback?: undefined): string | undefined;
export function envStr(name: string, fallback?: string): string | undefined {
  const v = process.env[name];
  return v === undefined || v.trim() === '' ? fallback : v.trim();
}

export function envInt(name: string, fallback: number): number {
  const v = envStr(name);
  if (v === undefined) return fallback;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : fallback;
}

export function envBool(name: string, fallback = false): boolean {
  const v = envStr(name);
  if (v === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(v.toLowerCase());
}

export function envJson<T>(name: string, fallback: T): T {
  const v = envStr(name);
  if (v === undefined) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

export function isStrict(): boolean {
  return envBool('PLUGIN_STRICT', false);
}

export function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
