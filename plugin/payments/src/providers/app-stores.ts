import { createPrivateKey, randomBytes, sign, type KeyObject } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

interface AppleTx {
  transactionId: string;
  originalTransactionId: string;
  productId: string;
  bundleId: string;
  type: string;
  purchaseDate: number;
  expiresDate?: number;
  revocationDate?: number;
  environment: 'Sandbox';
}

interface GooglePurchase {
  token: string;
  productId: string;
  kind: 'product' | 'subscription';
  purchaseState: number;
  consumptionState: number;
  acknowledgementState: number;
  expiryTime?: string;
  subscriptionState?: string;
}

const fixtures = path.resolve(import.meta.dirname, '..', '..', 'fixtures', 'app-store');

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64url');
}

function pemBody(pem: string): string {
  return pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
}

export class AppStoreSigner {
  private readonly key: KeyObject;
  private readonly x5c: string[];

  constructor(dir = fixtures) {
    this.key = createPrivateKey(readFileSync(path.join(dir, 'leaf.pk8.pem'), 'utf8'));
    this.x5c = [pemBody(readFileSync(path.join(dir, 'leaf.pem'), 'utf8')), pemBody(readFileSync(path.join(dir, 'root.pem'), 'utf8'))];
  }

  jws(payload: object): string {
    const header = b64url(JSON.stringify({ alg: 'ES256', x5c: this.x5c }));
    const body = b64url(JSON.stringify(payload));
    const sig = sign('sha256', Buffer.from(`${header}.${body}`), { key: this.key, dsaEncoding: 'ieee-p1363' });
    return `${header}.${body}.${b64url(sig)}`;
  }
}

function bearer(req: FastifyRequest): string | null {
  const h = req.headers.authorization;
  return typeof h === 'string' && h.toLowerCase().startsWith('bearer ') ? h.slice(7).trim() : null;
}

function id(prefix: string): string {
  return `${prefix}${Date.now()}${randomBytes(3).toString('hex')}`;
}

export interface AppStoresService {
  apple: Map<string, AppleTx>;
  google: Map<string, GooglePurchase>;
}

export function registerAppStores(app: FastifyInstance, signer = new AppStoreSigner()): AppStoresService {
  const apple = new Map<string, AppleTx>();
  const google = new Map<string, GooglePurchase>();
  const tokens = new Set<string>();

  app.post('/_apple/purchase', async (req, reply) => {
    const b = (req.body ?? {}) as { productId?: string; bundleId?: string; type?: string; expiresInDays?: number; originalTransactionId?: string };
    if (!b.productId) return reply.code(400).send({ error: 'productId is required' });
    const transactionId = id('2000000');
    const now = Date.now();
    const tx: AppleTx = {
      transactionId,
      originalTransactionId: b.originalTransactionId ?? transactionId,
      productId: b.productId,
      bundleId: b.bundleId ?? process.env.APPLE_IAP_BUNDLE_ID ?? 'com.velvetpitch.app',
      type: b.type ?? 'Consumable',
      purchaseDate: now,
      environment: 'Sandbox',
      ...(b.type === 'Auto-Renewable Subscription' ? { expiresDate: now + (b.expiresInDays ?? 30) * 86_400_000 } : {}),
    };
    apple.set(transactionId, tx);
    return { transactionId, signedTransaction: signer.jws(tx) };
  });

  app.post('/_apple/notify', async (req, reply) => {
    const b = (req.body ?? {}) as { transactionId?: string; notificationType?: string; url?: string };
    const tx = b.transactionId ? apple.get(b.transactionId) : undefined;
    if (!tx || !b.notificationType || !b.url) return reply.code(400).send({ error: 'transactionId, notificationType and url are required' });
    if (b.notificationType === 'REFUND') tx.revocationDate = Date.now();
    if (b.notificationType === 'DID_RENEW') tx.expiresDate = (tx.expiresDate ?? Date.now()) + 30 * 86_400_000;
    const signedPayload = signer.jws({ notificationType: b.notificationType, notificationUUID: id('n'), data: { bundleId: tx.bundleId, environment: tx.environment, signedTransactionInfo: signer.jws(tx) } });
    const res = await fetch(b.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signedPayload }) });
    return { delivered: res.ok, status: res.status };
  });

  const appleTx = async (req: FastifyRequest, reply: FastifyReply) => {
    if (!bearer(req)) return reply.code(401).send({ errorCode: 4010000, errorMessage: 'Unauthenticated' });
    const tx = apple.get((req.params as { id: string }).id);
    if (!tx) return reply.code(404).send({ errorCode: 4040010, errorMessage: 'Transaction id not found.' });
    return { signedTransactionInfo: signer.jws(tx) };
  };
  app.get('/inApps/v1/transactions/:id', appleTx);

  app.post('/token', async (req, reply) => {
    const body = (req.body ?? {}) as Record<string, string>;
    if (body.grant_type !== 'urn:ietf:params:oauth:grant-type:jwt-bearer' || !body.assertion) return reply.code(400).send({ error: 'invalid_grant' });
    const token = `ya29.local-${randomBytes(12).toString('hex')}`;
    tokens.add(token);
    return { access_token: token, expires_in: 3599, token_type: 'Bearer' };
  });

  app.post('/_google/purchase', async (req, reply) => {
    const b = (req.body ?? {}) as { productId?: string; kind?: 'product' | 'subscription'; expiresInDays?: number };
    if (!b.productId) return reply.code(400).send({ error: 'productId is required' });
    const token = `local.${randomBytes(18).toString('base64url')}`;
    const kind = b.kind ?? 'product';
    google.set(token, {
      token,
      productId: b.productId,
      kind,
      purchaseState: 0,
      consumptionState: 0,
      acknowledgementState: 0,
      ...(kind === 'subscription' ? { expiryTime: new Date(Date.now() + (b.expiresInDays ?? 30) * 86_400_000).toISOString(), subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE' } : {}),
    });
    return { purchaseToken: token };
  });

  app.post('/_google/rtdn', async (req, reply) => {
    const b = (req.body ?? {}) as { purchaseToken?: string; notificationType?: number; voided?: boolean; url?: string };
    const p = b.purchaseToken ? google.get(b.purchaseToken) : undefined;
    if (!p || !b.url) return reply.code(400).send({ error: 'purchaseToken and url are required' });
    const payload = b.voided
      ? { version: '1.0', packageName: process.env.GOOGLE_PLAY_PACKAGE_NAME ?? 'com.velvetpitch.app', voidedPurchaseNotification: { purchaseToken: p.token, orderId: id('GPA.'), productType: p.kind === 'subscription' ? 1 : 2 } }
      : { version: '1.0', packageName: process.env.GOOGLE_PLAY_PACKAGE_NAME ?? 'com.velvetpitch.app', subscriptionNotification: { version: '1.0', notificationType: b.notificationType ?? 2, purchaseToken: p.token, subscriptionId: p.productId } };
    if (b.voided) p.purchaseState = 1;
    if (b.notificationType === 13) p.subscriptionState = 'SUBSCRIPTION_STATE_EXPIRED';
    const res = await fetch(b.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: { data: Buffer.from(JSON.stringify(payload)).toString('base64'), messageId: id('m') }, subscription: 'projects/local/subscriptions/rtdn' }) });
    return { delivered: res.ok, status: res.status };
  });

  const authed = (req: FastifyRequest, reply: FastifyReply): boolean => {
    const t = bearer(req);
    if (!t || !tokens.has(t)) {
      void reply.code(401).send({ error: { code: 401, message: 'Request had invalid authentication credentials.', status: 'UNAUTHENTICATED' } });
      return false;
    }
    return true;
  };

  const notFound = (reply: FastifyReply) => reply.code(404).send({ error: { code: 404, message: 'The purchase token was not found.', status: 'NOT_FOUND' } });

  app.get('/androidpublisher/v3/applications/:pkg/purchases/products/:pid/tokens/:token', async (req, reply) => {
    if (!authed(req, reply)) return reply;
    const { pid, token } = req.params as { pid: string; token: string };
    const p = google.get(token);
    if (!p || p.productId !== pid) return notFound(reply);
    return { kind: 'androidpublisher#productPurchase', purchaseTimeMillis: String(Date.now()), purchaseState: p.purchaseState, consumptionState: p.consumptionState, acknowledgementState: p.acknowledgementState, orderId: `GPA.${token.slice(6, 20)}`, purchaseType: 0, regionCode: 'IN' };
  });

  app.post('/androidpublisher/v3/applications/:pkg/purchases/products/:pid/tokens/:tokenAction', async (req, reply) => {
    if (!authed(req, reply)) return reply;
    const { tokenAction } = req.params as { tokenAction: string };
    const i = tokenAction.lastIndexOf(':');
    const p = google.get(tokenAction.slice(0, i));
    if (!p) return notFound(reply);
    const action = tokenAction.slice(i + 1);
    if (action === 'acknowledge') p.acknowledgementState = 1;
    else if (action === 'consume') p.consumptionState = 1;
    else return reply.code(404).send({ error: { code: 404, message: 'Unknown action' } });
    return reply.code(204).send();
  });

  app.get('/androidpublisher/v3/applications/:pkg/purchases/subscriptionsv2/tokens/:token', async (req, reply) => {
    if (!authed(req, reply)) return reply;
    const p = google.get((req.params as { token: string }).token);
    if (!p || p.kind !== 'subscription') return notFound(reply);
    return {
      kind: 'androidpublisher#subscriptionPurchaseV2',
      regionCode: 'IN',
      subscriptionState: p.subscriptionState,
      acknowledgementState: p.acknowledgementState ? 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' : 'ACKNOWLEDGEMENT_STATE_PENDING',
      lineItems: [{ productId: p.productId, expiryTime: p.expiryTime }],
    };
  });

  app.post('/androidpublisher/v3/applications/:pkg/purchases/subscriptions/:pid/tokens/:tokenAction', async (req, reply) => {
    if (!authed(req, reply)) return reply;
    const { tokenAction } = req.params as { tokenAction: string };
    const p = google.get(tokenAction.slice(0, tokenAction.lastIndexOf(':')));
    if (!p) return notFound(reply);
    p.acknowledgementState = 1;
    return reply.code(204).send();
  });

  return { apple, google };
}
