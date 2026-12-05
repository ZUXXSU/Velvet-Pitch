import { createHmac, timingSafeEqual } from 'node:crypto';

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ab.length !== bb.length) {
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

export function hmacHex(secret: string, payload: string | Buffer): string {
  return createHmac('sha256', secret).update(payload).digest('hex');
}

export function hmacBase64(secret: string, payload: string | Buffer): string {
  return createHmac('sha256', secret).update(payload).digest('base64');
}

export function verifyRazorpayWebhook(rawBody: Buffer | string, signature: string | undefined, secret: string | undefined): boolean {
  if (!signature || !secret) return false;
  return safeEqual(hmacHex(secret, rawBody), signature.trim());
}

export function verifyRazorpayCheckout(orderId: string, paymentId: string, signature: string | undefined, keySecret: string | undefined): boolean {
  if (!signature || !keySecret) return false;
  return safeEqual(hmacHex(keySecret, `${orderId}|${paymentId}`), signature.trim());
}

export function verifyCashfreeWebhook(
  rawBody: Buffer | string,
  signature: string | undefined,
  timestamp: string | undefined,
  secret: string | undefined,
  toleranceSec = 24 * 3600,
  now = Date.now(),
): boolean {
  if (!signature || !timestamp || !secret) return false;
  const ts = Number(timestamp);
  if (!Number.isFinite(ts)) return false;
  const tsMs = ts < 1e12 ? ts * 1000 : ts;
  if (Math.abs(now - tsMs) > toleranceSec * 1000) return false;
  const body = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
  return safeEqual(hmacBase64(secret, timestamp + body), signature.trim());
}
