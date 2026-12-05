import { randomUUID } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { ConfigService } from '../../config/config.service.js';

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-razorpay-signature"]',
  'req.headers["x-webhook-signature"]',
  'res.headers["set-cookie"]',
  '*.password',
  '*.currentPassword',
  '*.newPassword',
  '*.otp',
  '*.code',
  '*.email',
  '*.phone',
  '*.whatsapp',
  '*.pan',
  '*.aadhaar',
  '*.aadhaarNumber',
  '*.accountNumber',
  '*.ifsc',
  '*.gstin',
  '*.accessToken',
  '*.refreshToken',
  '*.idToken',
  '*.mfaToken',
  '*.token',
  '*.secret',
  'body.*.email',
  'body.*.phone',
];

export function loggerParams(config: ConfigService): Params {
  const pretty = config.isDev && process.stdout.isTTY;
  return {
    pinoHttp: {
      level: config.get('LOG_LEVEL'),
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      genReqId: (req: IncomingMessage) => {
        const incoming = req.headers['x-request-id'];
        const value = Array.isArray(incoming) ? incoming[0] : incoming;
        return value && /^[A-Za-z0-9_-]{8,64}$/.test(value) ? value : randomUUID();
      },
      customAttributeKeys: { reqId: 'requestId' },
      autoLogging: {
        ignore: (req: IncomingMessage) => Boolean(req.url?.startsWith('/health') || req.url?.startsWith('/_next/') || req.url?.startsWith('/admin/_next/')),
      },
      serializers: {
        req: (req: { id?: string; method?: string; url?: string; remoteAddress?: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url?.split('?')[0],
          remoteAddress: req.remoteAddress,
        }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
      customLogLevel: (_req, res, err) => (err || res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info'),
      base: { service: config.get('OTEL_SERVICE_NAME'), env: config.get('APP_ENV') },
      transport: pretty ? { target: 'pino-pretty', options: { singleLine: true, translateTime: 'SYS:HH:MM:ss.l' } } : undefined,
    },
  };
}
