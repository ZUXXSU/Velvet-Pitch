const SECRET_KEYS = /^(authkey|apikey|api-key|api_key|x-api-key|authorization|client_secret|password|private_key|assertion|access_token|refresh_token|secret|key_secret|cookie|set-cookie)$/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[depth]';
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SECRET_KEYS.test(k) ? mask(v) : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

function mask(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v ?? '');
  if (!s) return '';
  return s.length <= 6 ? '***' : `${s.slice(0, 3)}***${s.slice(-2)}`;
}

export function truncateBody(value: unknown, max = 8192): unknown {
  if (value === undefined || value === null) return value;
  if (typeof value === 'string') return value.length > max ? `${value.slice(0, max)}…` : value;
  const s = JSON.stringify(value);
  if (s && s.length > max) return `${s.slice(0, max)}…`;
  return value;
}
