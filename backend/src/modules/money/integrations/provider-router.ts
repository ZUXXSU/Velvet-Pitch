import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../../infra/prisma/prisma.service.js';
import { AppError } from '../../../common/errors.js';
import type { ProviderMode } from '../money.config.js';
import { CashfreePayoutsProvider } from '../providers/cashfree-payouts.provider.js';
import { CashfreePgGateway } from '../providers/cashfree-pg.gateway.js';
import { CashfreeSecureIdProvider } from '../providers/cashfree-secure-id.provider.js';
import { IdfyProvider } from '../providers/idfy.provider.js';
import { RazorpayGateway } from '../providers/razorpay.gateway.js';
import { RazorpayxPayouts } from '../providers/razorpayx.payouts.js';
import { SignzyProvider } from '../providers/signzy.provider.js';
import {
  CAPABILITY_PROVIDERS,
  ProviderError,
  type BankValidationResult,
  type Capability,
  type KycProvider,
  type PaymentGateway,
  type PaymentProviderKey,
  type PayoutProvider,
  type ProviderAdapterBase,
  type ProviderKey,
} from '../providers/provider.types.js';
import { IntegrationSettingsService } from './integration-settings.service.js';

export interface Route {
  capability: Capability;
  provider: ProviderKey;
  mode: ProviderMode;
  isFallback: boolean;
}

export interface BankVerifier {
  verify(input: { refId: string; name: string; accountNumber: string; ifsc: string; refs: Record<string, Record<string, string> | undefined> }, mode: ProviderMode): Promise<BankValidationResult & { refs?: Record<string, Record<string, string> | undefined> }>;
}

const UNHEALTHY_WINDOW_MS = 5 * 60_000;

@Injectable()
export class ProviderRouter {
  private readonly log = new Logger(ProviderRouter.name);
  private readonly healthMemo = new Map<string, { healthy: boolean; at: number }>();

  constructor(
    private readonly settings: IntegrationSettingsService,
    private readonly prisma: PrismaService,
    private readonly razorpay: RazorpayGateway,
    private readonly razorpayx: RazorpayxPayouts,
    private readonly cashfreePg: CashfreePgGateway,
    private readonly cashfreePayouts: CashfreePayoutsProvider,
    private readonly cashfreeSecureId: CashfreeSecureIdProvider,
    private readonly signzy: SignzyProvider,
    private readonly idfy: IdfyProvider,
  ) {}

  gateway(key: string): PaymentGateway {
    if (key === 'razorpay') return this.razorpay;
    if (key === 'cashfree') return this.cashfreePg;
    throw new AppError('PROVIDER_UNSUPPORTED', `No payment gateway for ${key}`, 500);
  }

  payouts(key: string): PayoutProvider {
    if (key === 'razorpay') return this.razorpayx;
    if (key === 'cashfree') return this.cashfreePayouts;
    throw new AppError('PROVIDER_UNSUPPORTED', `No payout provider for ${key}`, 500);
  }

  kyc(key: string): KycProvider {
    if (key === 'cashfree') return this.cashfreeSecureId;
    if (key === 'signzy') return this.signzy;
    if (key === 'idfy') return this.idfy;
    throw new AppError('PROVIDER_UNSUPPORTED', `No KYC provider for ${key}`, 500);
  }

  bankVerifier(key: string): BankVerifier {
    if (key === 'razorpay') return { verify: (i, m) => this.razorpayx.validateBank(i, m) };
    const kyc = this.kyc(key);
    return { verify: (i, m) => kyc.verifyBank(i, m) };
  }

  adapterFor(capability: Capability, key: ProviderKey): ProviderAdapterBase {
    switch (capability) {
      case 'brand_checkout':
      case 'payment_links':
      case 'virtual_accounts':
      case 'refunds':
        return this.gateway(key);
      case 'payouts':
        return this.payouts(key);
      case 'bank_verification':
        return key === 'razorpay' ? this.razorpayx : this.kyc(key);
      default:
        return this.kyc(key);
    }
  }

  configured(capability: Capability, key: ProviderKey, mode: ProviderMode): boolean {
    if (!CAPABILITY_PROVIDERS[capability].includes(key)) return false;
    try {
      return this.adapterFor(capability, key).configured(mode);
    } catch {
      return false;
    }
  }

  async for(capability: Capability): Promise<Route[]> {
    const s = await this.settings.get(capability);
    if (!s.enabled) throw new AppError('CAPABILITY_DISABLED', `${capability} is currently disabled`, 503, { capability });
    const keys: { key: ProviderKey; isFallback: boolean }[] = [{ key: s.primaryProvider, isFallback: false }];
    if (s.fallbackProvider && s.fallbackProvider !== s.primaryProvider) keys.push({ key: s.fallbackProvider, isFallback: true });
    const routes = keys
      .filter((k) => this.configured(capability, k.key, s.mode))
      .map((k) => ({ capability, provider: k.key, mode: s.mode, isFallback: k.isFallback }));
    if (!routes.length) {
      throw new AppError('PROVIDER_NOT_CONFIGURED', `No configured provider for ${capability}`, 503, { capability });
    }
    if (routes.length > 1 && (await this.recentlyUnhealthy(capability, routes[0]!.provider))) {
      routes.push(routes.shift()!);
    }
    return routes;
  }

  async run<T>(capability: Capability, fn: (route: Route) => Promise<T>, opts: { allowFallbackOnError?: boolean } = {}): Promise<{ result: T; route: Route }> {
    const allowFallback = opts.allowFallbackOnError ?? capability !== 'payouts';
    const routes = await this.for(capability);
    let lastErr: unknown;
    for (let i = 0; i < routes.length; i++) {
      const route = routes[i]!;
      try {
        const result = await fn(route);
        this.noteHealth(capability, route.provider, true);
        return { result, route };
      } catch (err) {
        lastErr = err;
        const outage = err instanceof ProviderError && err.retryable;
        if (outage) this.noteHealth(capability, route.provider, false, (err as Error).message);
        if (!outage || !allowFallback || i === routes.length - 1) break;
        this.log.warn(`${capability}: ${route.provider} unavailable (${(err as Error).message}); falling back`);
      }
    }
    throw this.toAppError(lastErr);
  }

  async payoutRouteForNewTransfer(): Promise<Route> {
    const routes = await this.for('payouts');
    return routes[0]!;
  }

  toAppError(err: unknown): Error {
    if (err instanceof ProviderError) {
      const status = err.status && err.status >= 400 && err.status < 500 && err.status !== 429 ? 422 : 502;
      return new AppError(err.code === 'CUSTOMER_PHONE_REQUIRED' ? 'BILLING_PHONE_REQUIRED' : 'PROVIDER_ERROR', err.message, err.code === 'CUSTOMER_PHONE_REQUIRED' ? 422 : status, {
        provider: err.provider,
        providerCode: err.code,
      });
    }
    return err instanceof Error ? err : new Error(String(err));
  }

  private async recentlyUnhealthy(capability: Capability, key: ProviderKey): Promise<boolean> {
    const memo = this.healthMemo.get(`${capability}:${key}`);
    if (memo) return !memo.healthy && Date.now() - memo.at < UNHEALTHY_WINDOW_MS;
    const row = await this.prisma.providerHealth.findUnique({ where: { provider_capability: { provider: key, capability } } }).catch(() => null);
    if (!row?.lastCheckedAt) return false;
    return !row.healthy && Date.now() - row.lastCheckedAt.getTime() < UNHEALTHY_WINDOW_MS;
  }

  private noteHealth(capability: Capability, key: ProviderKey, healthy: boolean, error?: string): void {
    const memoKey = `${capability}:${key}`;
    const prev = this.healthMemo.get(memoKey);
    this.healthMemo.set(memoKey, { healthy, at: Date.now() });
    if (prev && prev.healthy === healthy && Date.now() - prev.at < 60_000) return;
    void this.recordHealth(capability, key, healthy, error).catch(() => undefined);
  }

  async recordHealth(capability: Capability, key: ProviderKey, healthy: boolean, error?: string, configured?: boolean): Promise<void> {
    const s = await this.settings.get(capability);
    const isConfigured = configured ?? this.configured(capability, key, s.mode);
    await this.prisma.providerHealth.upsert({
      where: { provider_capability: { provider: key, capability } },
      create: { provider: key, capability, configured: isConfigured, healthy, lastError: error ?? null, lastCheckedAt: new Date() },
      update: { configured: isConfigured, healthy, lastError: error ?? null, lastCheckedAt: new Date() },
    });
  }

  async healthRows(capability: Capability): Promise<Map<string, { healthy: boolean; lastCheckedAt: Date | null; lastError: string | null }>> {
    const rows = await this.prisma.providerHealth.findMany({ where: { capability } });
    return new Map(rows.map((r) => [r.provider as string, { healthy: r.healthy, lastCheckedAt: r.lastCheckedAt, lastError: r.lastError }]));
  }

  async test(capability: Capability, key: ProviderKey, mode: ProviderMode): Promise<{ key: ProviderKey; configured: boolean; healthy: boolean; error?: string; latencyMs?: number }> {
    const configured = this.configured(capability, key, mode);
    if (!configured) {
      await this.recordHealth(capability, key, false, 'credentials missing for mode', false);
      return { key, configured, healthy: false, error: 'credentials missing for mode' };
    }
    const started = Date.now();
    try {
      await this.adapterFor(capability, key).ping(mode);
      await this.recordHealth(capability, key, true, undefined, true);
      this.healthMemo.set(`${capability}:${key}`, { healthy: true, at: Date.now() });
      return { key, configured, healthy: true, latencyMs: Date.now() - started };
    } catch (err) {
      const message = (err as Error).message.slice(0, 500);
      await this.recordHealth(capability, key, false, message, true);
      this.healthMemo.set(`${capability}:${key}`, { healthy: false, at: Date.now() });
      return { key, configured, healthy: false, error: message, latencyMs: Date.now() - started };
    }
  }

  static isPaymentProvider(key: string): key is PaymentProviderKey {
    return key === 'razorpay' || key === 'cashfree';
  }
}
