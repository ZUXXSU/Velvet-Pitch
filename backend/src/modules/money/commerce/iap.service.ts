import { X509Certificate, createPublicKey } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { SignJWT, compactVerify, decodeJwt, decodeProtectedHeader, importPKCS8 } from 'jose';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { AuthUser } from '../../../common/types/auth-user.js';
import { AuditService } from '../../core/audit/audit.service.js';
import type { Period } from './commerce.constants.js';
import { LedgerService } from './ledger.service.js';
import { StoreService, toOrder, type PricedItem } from './store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { subjectOf, type Subject } from './subject.js';

export interface IapConfig {
  appleApiUrl: string;
  appleSandboxUrl: string;
  appleIssuerId?: string;
  appleKeyId?: string;
  applePrivateKey?: string;
  appleBundleId?: string;
  appleRootSha256?: string;
  googleApiUrl: string;
  googleTokenUrl: string;
  googleServiceAccount?: { client_email: string; private_key: string };
  googlePackage?: string;
  googleRtdnToken?: string;
}

export function loadIapConfig(env: NodeJS.ProcessEnv = process.env): IapConfig {
  let sa: IapConfig['googleServiceAccount'];
  try {
    sa = env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON ? (JSON.parse(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) as IapConfig['googleServiceAccount']) : undefined;
  } catch {
    sa = undefined;
  }
  const v = (k: string) => env[k]?.trim() || undefined;
  return {
    appleApiUrl: v('APPLE_IAP_API_URL') ?? 'https://api.storekit.itunes.apple.com',
    appleSandboxUrl: v('APPLE_IAP_SANDBOX_URL') ?? 'https://api.storekit-sandbox.itunes.apple.com',
    appleIssuerId: v('APPLE_IAP_ISSUER_ID'),
    appleKeyId: v('APPLE_IAP_KEY_ID'),
    applePrivateKey: v('APPLE_IAP_PRIVATE_KEY')?.replace(/\\n/g, '\n'),
    appleBundleId: v('APPLE_IAP_BUNDLE_ID'),
    appleRootSha256: v('APPLE_IAP_ROOT_SHA256'),
    googleApiUrl: v('GOOGLE_PLAY_API_URL') ?? 'https://androidpublisher.googleapis.com',
    googleTokenUrl: v('GOOGLE_OAUTH_TOKEN_URL') ?? 'https://oauth2.googleapis.com/token',
    googleServiceAccount: sa,
    googlePackage: v('GOOGLE_PLAY_PACKAGE_NAME'),
    googleRtdnToken: v('GOOGLE_RTDN_TOKEN'),
  };
}

interface AppleTransaction {
  transactionId: string;
  originalTransactionId?: string;
  productId: string;
  bundleId: string;
  type?: string;
  expiresDate?: number;
  revocationDate?: number;
  purchaseDate?: number;
}

export async function verifyAppleJws<T>(jws: string, rootSha256?: string): Promise<T> {
  const header = decodeProtectedHeader(jws) as { x5c?: string[]; alg?: string };
  const chain = (header.x5c ?? []).map((c) => new X509Certificate(Buffer.from(c, 'base64')));
  if (!chain.length) throw new AppError('IAP_INVALID', 'Missing certificate chain', 422);
  for (let i = 0; i < chain.length - 1; i++) {
    if (!chain[i]!.verify(chain[i + 1]!.publicKey)) throw new AppError('IAP_INVALID', 'Certificate chain is invalid', 422);
  }
  if (rootSha256) {
    const root = chain[chain.length - 1]!;
    if (root.fingerprint256.replace(/:/g, '').toLowerCase() !== rootSha256.replace(/:/g, '').toLowerCase()) throw new AppError('IAP_INVALID', 'Untrusted certificate root', 422);
  }
  const { payload } = await compactVerify(jws, createPublicKey(chain[0]!.publicKey.export({ type: 'spki', format: 'pem' })));
  return JSON.parse(new TextDecoder().decode(payload)) as T;
}

@Injectable()
export class IapService {
  private readonly logger = new Logger(IapService.name);
  private readonly cfg = loadIapConfig();
  private googleToken: { token: string; exp: number } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly store: StoreService,
    private readonly subscriptions: SubscriptionsService,
    private readonly ledger: LedgerService,
    private readonly audit: AuditService,
  ) {}

  private async product(s: Subject, channel: 'ios_iap' | 'android_play', productId: string): Promise<PricedItem> {
    const field = channel === 'ios_iap' ? 'appleProductId' : 'googleProductId';
    const pack = await this.prisma.gemPack.findFirst({ where: { [field]: productId, active: true } });
    if (pack) return this.store.priceItem(s, { type: 'gem_pack', id: pack.id });
    const creditPack = await this.prisma.creditPack.findFirst({ where: { [field]: productId, active: true } });
    if (creditPack) return this.store.priceItem(s, { type: 'credit_pack', id: creditPack.id });
    const price = await this.prisma.planPrice.findFirst({ where: { [field]: productId, active: true }, include: { plan: true } });
    if (price) return this.store.priceItem(s, { type: 'subscription', id: price.plan.key, period: price.period as Period });
    throw AppError.notFound('Store product');
  }

  private async appleJwt(): Promise<string> {
    const c = this.cfg;
    if (!c.appleIssuerId || !c.appleKeyId || !c.applePrivateKey || !c.appleBundleId) throw new AppError('PROVIDER_NOT_CONFIGURED', 'Apple in-app purchases are not configured', 503);
    const key = await importPKCS8(c.applePrivateKey, 'ES256');
    return new SignJWT({ bid: c.appleBundleId })
      .setProtectedHeader({ alg: 'ES256', kid: c.appleKeyId, typ: 'JWT' })
      .setIssuer(c.appleIssuerId)
      .setIssuedAt()
      .setExpirationTime('10m')
      .setAudience('appstoreconnect-v1')
      .sign(key);
  }

  private async appleTransaction(transactionId: string): Promise<AppleTransaction> {
    const jwt = await this.appleJwt();
    for (const base of [this.cfg.appleApiUrl, this.cfg.appleSandboxUrl]) {
      const res = await fetch(`${base.replace(/\/$/, '')}/inApps/v1/transactions/${encodeURIComponent(transactionId)}`, { headers: { authorization: `Bearer ${jwt}` } });
      if (res.status === 404) continue;
      if (!res.ok) throw new AppError('IAP_PROVIDER_ERROR', `Apple returned ${res.status}`, 502);
      const body = (await res.json()) as { signedTransactionInfo: string };
      return verifyAppleJws<AppleTransaction>(body.signedTransactionInfo, this.cfg.appleRootSha256);
    }
    throw new AppError('IAP_INVALID', 'Transaction not found at Apple', 422);
  }

  async verifyApple(user: AuthUser, body: { signedTransaction?: string; receiptData?: string; transactionId?: string; productId: string }) {
    const s = subjectOf(user);
    let transactionId = body.transactionId;
    if (!transactionId && body.signedTransaction) transactionId = String((decodeJwt(body.signedTransaction) as { transactionId?: string }).transactionId ?? '');
    if (!transactionId) throw AppError.badRequest('VALIDATION_FAILED', 'signedTransaction or transactionId is required');
    const tx = await this.appleTransaction(transactionId);
    if (this.cfg.appleBundleId && tx.bundleId !== this.cfg.appleBundleId) throw new AppError('IAP_INVALID', 'Wrong app bundle', 422);
    if (tx.productId !== body.productId) throw new AppError('IAP_INVALID', 'Product mismatch', 422);
    if (tx.revocationDate) throw new AppError('IAP_REVOKED', 'This purchase was refunded', 409);
    return this.fulfil(user, s, 'ios_iap', tx.productId, `apple:${tx.transactionId}`, tx.originalTransactionId ? `apple:${tx.originalTransactionId}` : null, tx.expiresDate ? new Date(tx.expiresDate) : null);
  }

  private async googleAccessToken(): Promise<string> {
    if (this.googleToken && this.googleToken.exp > Date.now() + 60_000) return this.googleToken.token;
    const sa = this.cfg.googleServiceAccount;
    if (!sa || !this.cfg.googlePackage) throw new AppError('PROVIDER_NOT_CONFIGURED', 'Google Play billing is not configured', 503);
    const key = await importPKCS8(sa.private_key, 'RS256');
    const assertion = await new SignJWT({ scope: 'https://www.googleapis.com/auth/androidpublisher' })
      .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
      .setIssuer(sa.client_email)
      .setAudience(this.cfg.googleTokenUrl)
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(key);
    const res = await fetch(this.cfg.googleTokenUrl, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) });
    if (!res.ok) throw new AppError('IAP_PROVIDER_ERROR', `Google token exchange failed (${res.status})`, 502);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.googleToken = { token: body.access_token, exp: Date.now() + body.expires_in * 1000 };
    return body.access_token;
  }

  private async google(path: string, method: 'GET' | 'POST' = 'GET'): Promise<Record<string, unknown>> {
    const token = await this.googleAccessToken();
    const res = await fetch(`${this.cfg.googleApiUrl.replace(/\/$/, '')}/androidpublisher/v3/applications/${encodeURIComponent(this.cfg.googlePackage!)}${path}`, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: method === 'POST' ? '{}' : undefined });
    if (res.status === 404 || res.status === 410) throw new AppError('IAP_INVALID', 'Purchase not found at Google Play', 422);
    if (!res.ok) throw new AppError('IAP_PROVIDER_ERROR', `Google Play returned ${res.status}`, 502);
    const text = await res.text();
    return text ? (JSON.parse(text) as Record<string, unknown>) : {};
  }

  async verifyGoogle(user: AuthUser, body: { productId: string; purchaseToken: string; kind: 'product' | 'subscription' }) {
    const s = subjectOf(user);
    const token = encodeURIComponent(body.purchaseToken);
    if (body.kind === 'product') {
      const p = await this.google(`/purchases/products/${encodeURIComponent(body.productId)}/tokens/${token}`);
      if (Number(p.purchaseState ?? 1) !== 0) throw new AppError('IAP_INVALID', 'Purchase is not completed', 422);
      const order = await this.fulfil(user, s, 'android_play', body.productId, `google:${body.purchaseToken}`, null, null);
      if (Number(p.acknowledgementState ?? 0) === 0) await this.google(`/purchases/products/${encodeURIComponent(body.productId)}/tokens/${token}:acknowledge`, 'POST').catch((e: unknown) => this.logger.warn(String(e)));
      if (Number(p.consumptionState ?? 0) === 0) await this.google(`/purchases/products/${encodeURIComponent(body.productId)}/tokens/${token}:consume`, 'POST').catch((e: unknown) => this.logger.warn(String(e)));
      return order;
    }
    const sub = await this.google(`/purchases/subscriptionsv2/tokens/${token}`);
    const state = String(sub.subscriptionState ?? '');
    if (!['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'].includes(state)) throw new AppError('IAP_INVALID', `Subscription is ${state || 'unknown'}`, 422);
    const line = ((sub.lineItems as { productId: string; expiryTime?: string }[] | undefined) ?? [])[0];
    if (!line || line.productId !== body.productId) throw new AppError('IAP_INVALID', 'Product mismatch', 422);
    const order = await this.fulfil(user, s, 'android_play', body.productId, `google:${body.purchaseToken}:${line.expiryTime ?? ''}`, `google:${body.purchaseToken}`, line.expiryTime ? new Date(line.expiryTime) : null);
    if (String(sub.acknowledgementState ?? '') === 'ACKNOWLEDGEMENT_STATE_PENDING') {
      await this.google(`/purchases/subscriptions/${encodeURIComponent(body.productId)}/tokens/${token}:acknowledge`, 'POST').catch((e: unknown) => this.logger.warn(String(e)));
    }
    return order;
  }

  private async fulfil(user: AuthUser, s: Subject, channel: 'ios_iap' | 'android_play', productId: string, externalId: string, subscriptionExternalId: string | null, expiresAt: Date | null) {
    const existing = await this.prisma.storeOrder.findUnique({ where: { externalId } });
    if (existing) {
      if (existing.subjectType !== s.subjectType || existing.subjectId !== s.subjectId) throw AppError.conflict('IAP_ALREADY_USED', 'This purchase belongs to another account');
      return toOrder(existing);
    }
    const priced = await this.product(s, channel, productId);
    const order = await this.store.createOrder(user, s, priced, { channel, meta: { productId } });
    await this.prisma.storeOrder.update({ where: { id: order.id }, data: { externalId } });
    const paid = await this.store.fulfill(order.id, { provider: channel === 'ios_iap' ? 'apple' : 'google', paymentId: externalId });
    if (priced.itemType === 'subscription' && subscriptionExternalId) {
      const sub = await this.prisma.subscription.findFirst({ where: { subjectType: s.subjectType, subjectId: s.subjectId, status: { in: ['active', 'trialing'] } }, orderBy: { createdAt: 'desc' } });
      if (sub) {
        const clash = await this.prisma.subscription.findUnique({ where: { externalId: subscriptionExternalId } });
        await this.prisma.subscription.update({ where: { id: sub.id }, data: { channel, ...(clash && clash.id !== sub.id ? {} : { externalId: subscriptionExternalId }), ...(expiresAt ? { currentPeriodEnd: expiresAt } : {}) } });
      }
    }
    await this.audit.record({ actorId: user.userId, action: 'store.iap_verified', entityType: 'store_order', entityId: order.id, data: { channel, productId } });
    return toOrder(paid);
  }

  private async revoke(externalPrefix: string, reason: string): Promise<number> {
    const orders = await this.prisma.storeOrder.findMany({ where: { externalId: { startsWith: externalPrefix }, status: 'paid' } });
    for (const o of orders) {
      const s = { subjectType: o.subjectType as Subject['subjectType'], subjectId: o.subjectId };
      await this.prisma.$transaction(async (tx) => {
        const bal = await this.ledger.balances(s.subjectType, s.subjectId, tx);
        const take = Math.min(o.gemsCredited, bal.paid);
        if (take > 0) await this.ledger.reversePaid(tx, s, take, `Store refund: ${o.itemName}`, `order:${o.id}:store-refund`);
        await tx.storeOrder.update({ where: { id: o.id }, data: { status: 'refunded', refundedAt: new Date(), meta: { ...(o.meta as object), refundReason: reason } } });
      });
    }
    return orders.length;
  }

  async appleNotification(signedPayload: string): Promise<{ ok: true; type: string }> {
    const n = await verifyAppleJws<{ notificationType: string; data?: { signedTransactionInfo?: string } }>(signedPayload, this.cfg.appleRootSha256);
    const tx = n.data?.signedTransactionInfo ? await verifyAppleJws<AppleTransaction>(n.data.signedTransactionInfo, this.cfg.appleRootSha256) : null;
    if (!tx) return { ok: true, type: n.notificationType };
    const subExt = `apple:${tx.originalTransactionId ?? tx.transactionId}`;
    if (n.notificationType === 'REFUND' || n.notificationType === 'REVOKE') {
      await this.revoke(`apple:${tx.transactionId}`, n.notificationType);
      await this.prisma.subscription.updateMany({ where: { externalId: subExt }, data: { status: 'canceled', endedAt: new Date() } });
    } else if (n.notificationType === 'DID_RENEW' && tx.expiresDate) {
      await this.prisma.subscription.updateMany({ where: { externalId: subExt }, data: { status: 'active', currentPeriodEnd: new Date(tx.expiresDate), graceEndsAt: null } });
    } else if (n.notificationType === 'EXPIRED' || n.notificationType === 'GRACE_PERIOD_EXPIRED') {
      await this.prisma.subscription.updateMany({ where: { externalId: subExt }, data: { status: 'expired', endedAt: new Date() } });
    } else if (n.notificationType === 'DID_FAIL_TO_RENEW') {
      await this.prisma.subscription.updateMany({ where: { externalId: subExt }, data: { status: 'grace', graceEndsAt: new Date(Date.now() + 16 * 86_400_000) } });
    }
    await this.audit.record({ action: 'store.apple_notification', entityType: 'subscription', data: { type: n.notificationType, transactionId: tx.transactionId } });
    return { ok: true, type: n.notificationType };
  }

  async googleRtdn(token: string | undefined, body: { message?: { data?: string } }): Promise<{ ok: true; type: string }> {
    if (!this.cfg.googleRtdnToken || token !== this.cfg.googleRtdnToken) throw new AppError('UNAUTHENTICATED', 'Invalid RTDN token', 401);
    const raw = body.message?.data ? Buffer.from(body.message.data, 'base64').toString('utf8') : '{}';
    const n = JSON.parse(raw) as {
      subscriptionNotification?: { notificationType: number; purchaseToken: string };
      voidedPurchaseNotification?: { purchaseToken: string };
    };
    if (n.voidedPurchaseNotification) {
      await this.revoke(`google:${n.voidedPurchaseNotification.purchaseToken}`, 'VOIDED');
      await this.prisma.subscription.updateMany({ where: { externalId: `google:${n.voidedPurchaseNotification.purchaseToken}` }, data: { status: 'canceled', endedAt: new Date() } });
      return { ok: true, type: 'voided' };
    }
    const sn = n.subscriptionNotification;
    if (sn) {
      const ext = `google:${sn.purchaseToken}`;
      if ([12, 13].includes(sn.notificationType)) await this.prisma.subscription.updateMany({ where: { externalId: ext }, data: { status: 'expired', endedAt: new Date() } });
      if (sn.notificationType === 3) await this.prisma.subscription.updateMany({ where: { externalId: ext }, data: { cancelAtPeriodEnd: true, canceledAt: new Date() } });
      if (sn.notificationType === 6) await this.prisma.subscription.updateMany({ where: { externalId: ext }, data: { status: 'grace', graceEndsAt: new Date(Date.now() + 7 * 86_400_000) } });
      if ([1, 2, 4, 7].includes(sn.notificationType)) {
        const sub = await this.google(`/purchases/subscriptionsv2/tokens/${encodeURIComponent(sn.purchaseToken)}`).catch(() => null);
        const exp = ((sub?.lineItems as { expiryTime?: string }[] | undefined) ?? [])[0]?.expiryTime;
        if (exp) await this.prisma.subscription.updateMany({ where: { externalId: ext }, data: { status: 'active', currentPeriodEnd: new Date(exp), graceEndsAt: null, cancelAtPeriodEnd: false } });
      }
      return { ok: true, type: `subscription_${sn.notificationType}` };
    }
    return { ok: true, type: 'ignored' };
  }
}
