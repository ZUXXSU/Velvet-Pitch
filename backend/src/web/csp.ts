import { createHash } from 'node:crypto';
import type { ConfigService } from '../config/config.service.js';

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(/^[a-z]+:\/\//i.test(url) ? url : `https://${url}`).origin;
  } catch {
    return null;
  }
}

export function storageOrigins(config: ConfigService): string[] {
  const out = new Set<string>();
  const add = (u: string | null) => u && out.add(u);
  add(origin(config.get('CDN_URL')));
  switch (config.get('CLOUD_PROVIDER')) {
    case 'aws': {
      const endpoint = config.awsEndpoint('s3');
      if (endpoint) add(origin(endpoint));
      const region = config.get('AWS_REGION');
      for (const b of [config.get('STORAGE_BUCKET_PUBLIC'), config.get('STORAGE_BUCKET_PRIVATE')]) {
        add(`https://${b}.s3.${region}.amazonaws.com`);
      }
      add(`https://s3.${region}.amazonaws.com`);
      break;
    }
    case 'azure': {
      const conn = config.get('AZURE_STORAGE_CONNECTION_STRING');
      const blobEndpoint = conn ? /BlobEndpoint=([^;]+)/i.exec(conn)?.[1] : undefined;
      if (blobEndpoint) add(origin(blobEndpoint));
      const account = config.get('AZURE_STORAGE_ACCOUNT');
      if (account) add(`https://${account}.blob.core.windows.net`);
      break;
    }
    case 'gcp': {
      const emulator = config.get('STORAGE_EMULATOR_HOST');
      add(emulator ? origin(emulator) : 'https://storage.googleapis.com');
      break;
    }
  }
  return [...out];
}

export function inlineScriptHashes(html: string): string[] {
  const hashes = new Set<string>();
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] ?? '';
    const body = m[2] ?? '';
    if (/\bsrc\s*=/i.test(attrs) || !body.trim()) continue;
    if (/type\s*=\s*["']?application\/(ld\+)?json/i.test(attrs)) continue;
    hashes.add(`'sha256-${createHash('sha256').update(body, 'utf8').digest('base64')}'`);
  }
  return [...hashes];
}

export class CspBuilder {
  private readonly scriptOrigins: string[];
  private readonly frameOrigins: string[];
  private readonly connectOrigins: string[];
  private readonly imgOrigins: string[];
  private readonly upgradeInsecure: boolean;

  constructor(config: ConfigService) {
    this.upgradeInsecure = (config.get('PUBLIC_WEB_URL') ?? '').startsWith('https://');
    const razorpayScript = origin(config.get('RAZORPAY_CHECKOUT_URL'));
    const cashfreeSdk = origin(config.get('CASHFREE_SDK_URL'));
    const googleAccounts = origin(config.get('GOOGLE_OAUTH_BASE')) ?? 'https://accounts.google.com';
    const razorpayApi = origin(config.get('RAZORPAY_API_BASE'));
    const cashfreePg = origin(config.cashfreePgBase);
    const storage = storageOrigins(config);
    this.scriptOrigins = uniq(['https://checkout.razorpay.com', 'https://sdk.cashfree.com', razorpayScript, cashfreeSdk, googleAccounts]);
    this.frameOrigins = uniq([
      'https://api.razorpay.com',
      'https://checkout.razorpay.com',
      'https://sdk.cashfree.com',
      'https://api.cashfree.com',
      'https://sandbox.cashfree.com',
      razorpayScript,
      razorpayApi,
      cashfreeSdk,
      cashfreePg,
      googleAccounts,
    ]);
    this.connectOrigins = uniq([
      ...storage,
      googleAccounts,
      'https://lumberjack.razorpay.com',
      'https://api.razorpay.com',
      razorpayApi,
      cashfreePg,
      cashfreeSdk,
      'https://sdk.cashfree.com',
      'https://api.cashfree.com',
      'https://sandbox.cashfree.com',
    ]);
    this.imgOrigins = uniq([...storage, 'https:']);
  }

  html(hashes: string[]): string {
    const scriptSrc = hashes.length > 300 ? ["'self'", "'unsafe-inline'"] : ["'self'", ...hashes];
    return [
      "default-src 'self'",
      `script-src ${[...scriptSrc, ...this.scriptOrigins].join(' ')}`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      `img-src 'self' data: blob: ${this.imgOrigins.join(' ')}`,
      "media-src 'self' blob: https:",
      `connect-src 'self' ${this.connectOrigins.join(' ')}`,
      `frame-src ${this.frameOrigins.join(' ')}`,
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self' https://api.razorpay.com https://api.cashfree.com https://sandbox.cashfree.com",
      "frame-ancestors 'none'",
      ...(this.upgradeInsecure ? ['upgrade-insecure-requests'] : []),
    ].join('; ');
  }

  static api(): string {
    return "default-src 'none'; frame-ancestors 'none'; base-uri 'none'";
  }

  static docs(): string {
    return "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'";
  }
}

function uniq(values: (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((v): v is string => Boolean(v)))];
}
