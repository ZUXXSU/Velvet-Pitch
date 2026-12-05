export function env(name: string, fallback?: string): string {
  const value = process.env[name];
  if (value !== undefined && value !== '') return value;
  if (fallback !== undefined) return fallback;
  throw new Error(`${name} is required`);
}

export function list(name: string, fallback: string): string[] {
  return env(name, fallback)
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v.length > 0);
}

export function log(scope: string, message: string): void {
  process.stdout.write(`[cloud-seed:${scope}] ${message}\n`);
}

export function errorCode(err: unknown): number | string | undefined {
  if (err && typeof err === 'object') {
    const e = err as { statusCode?: number; code?: number | string; status?: number };
    return e.statusCode ?? e.code ?? e.status;
  }
  return undefined;
}

export function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export async function retry<T>(scope: string, label: string, fn: () => Promise<T>): Promise<T> {
  const attempts = Number(env('SEED_MAX_ATTEMPTS', '60'));
  let last: unknown;
  for (let i = 1; i <= attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      log(scope, `${label} attempt ${i}/${attempts} failed: ${message(err)}`);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw last instanceof Error ? last : new Error(`${label} failed`);
}
