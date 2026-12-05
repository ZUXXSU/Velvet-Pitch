const SENSITIVE_KEY = /^(password|passwordhash|currentpassword|newpassword|otp|code|token|accesstoken|refreshtoken|idtoken|mfatoken|secret|.*secret.*|.*enc|.*hash|email|phone|whatsapp|mobile|pan|aadhaar.*|accountnumber|ifsc|gstin|dateofbirth|authorization|cookie)$/i;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 8) return '[depth]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Buffer.isBuffer(value)) return '[binary]';
  if (Array.isArray(value)) return value.slice(0, 100).map((v) => redact(v, depth + 1));
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? (v === null || v === undefined ? v : '[REDACTED]') : redact(v, depth + 1);
    }
    return out;
  }
  return value;
}

export function diffObjects(before: unknown, after: unknown): { before?: unknown; after?: unknown } | null {
  if (before === undefined && after === undefined) return null;
  if (!before || !after || typeof before !== 'object' || typeof after !== 'object') {
    return { before: redact(before), after: redact(after) };
  }
  const b = before as Record<string, unknown>;
  const a = after as Record<string, unknown>;
  const keys = new Set([...Object.keys(b), ...Object.keys(a)]);
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const k of keys) {
    if (JSON.stringify(b[k], big) !== JSON.stringify(a[k], big)) {
      changedBefore[k] = b[k];
      changedAfter[k] = a[k];
    }
  }
  return { before: redact(changedBefore), after: redact(changedAfter) };
}

function big(_k: string, v: unknown): unknown {
  return typeof v === 'bigint' ? v.toString() : v;
}
