import type { Config, Settings } from './config.js';
import { bus } from './events.js';
import type { Store } from './store.js';

const NUMERIC: Array<keyof Settings> = [
  'webhookDelayMs',
  'lifecycleStepMs',
  'pendingMs',
  'reversalMs',
  'validationDelayMs',
  'settlementDelayMs',
  'timeoutSleepMs',
  'payoutTimeoutSleepMs',
];

export type BalanceAccount = 'razorpayx' | 'cashfree_payouts';

export class SettingsService {
  constructor(
    private readonly cfg: Config,
    private readonly store: Store,
  ) {}

  get(): Settings {
    const o = this.store.kvGet<Partial<Settings>>('settings') ?? {};
    return { ...this.cfg.settings, ...o };
  }

  update(patch: Record<string, unknown>): Settings {
    const cur = this.store.kvGet<Partial<Settings>>('settings') ?? {};
    const next: Partial<Settings> = { ...cur };
    if (typeof patch.strictAuth === 'boolean') next.strictAuth = patch.strictAuth;
    if (typeof patch.lenientVrs === 'boolean') next.lenientVrs = patch.lenientVrs;
    if (patch.cashfreeSignatureVariant === 'dot' || patch.cashfreeSignatureVariant === 'plain') next.cashfreeSignatureVariant = patch.cashfreeSignatureVariant;
    if (patch.autocollectFormat === 'json' || patch.autocollectFormat === 'form') next.autocollectFormat = patch.autocollectFormat;
    for (const k of NUMERIC) {
      const v = patch[k];
      if (v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0) (next as Record<string, unknown>)[k] = Number(v);
    }
    this.store.kvSet('settings', next);
    const merged = this.get();
    bus.emit('settings', merged);
    return merged;
  }

  balance(account: BalanceAccount): number {
    const v = this.store.kvGet<number>(`balance.${account}`);
    return v === undefined ? this.cfg.initialBalances[account] : v;
  }

  setBalance(account: BalanceAccount, paise: number): number {
    const v = Math.round(paise);
    this.store.kvSet(`balance.${account}`, v);
    bus.emit('balance', { account, balance: v });
    return v;
  }

  adjust(account: BalanceAccount, deltaPaise: number): number {
    return this.setBalance(account, this.balance(account) + deltaPaise);
  }
}
