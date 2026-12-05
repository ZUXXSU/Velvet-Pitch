export async function postOrThrow(
  provider: string,
  url: string,
  init: { headers: Record<string, string>; body: string },
): Promise<unknown> {
  const res = await fetch(url, { method: 'POST', headers: init.headers, body: init.body, signal: AbortSignal.timeout(10_000) });
  const text = await res.text().catch(() => '');
  if (!res.ok) throw new Error(`${provider} responded ${res.status}: ${text.slice(0, 200)}`);
  try {
    return text ? (JSON.parse(text) as unknown) : {};
  } catch {
    return { raw: text.slice(0, 200) };
  }
}

export function toMsisdn(e164: string): string {
  const digits = e164.replace(/\D/g, '');
  return digits.length === 10 ? `91${digits}` : digits;
}
