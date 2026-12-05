import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { mapRazorpayxPayoutStatus } from '../domain/state-machines.js';
import { nameMatchScore } from '../domain/name-match.js';
import { basicAuth, narration, obj, providerFetch, str } from './http.js';
import { ProviderError, type BeneficiaryRefs, type PayoutProvider, type TransferResult } from './provider.types.js';

type Json = Record<string, unknown>;

@Injectable()
export class RazorpayxPayouts implements PayoutProvider {
  readonly key = 'razorpay' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(mode: ProviderMode): boolean {
    const { keyId, keySecret, accountNumber } = this.cfg.razorpayx;
    if (!keyId || !keySecret || !accountNumber) return false;
    if (keyId.startsWith('rzp_live_')) return mode === 'live';
    if (keyId.startsWith('rzp_test_')) return mode === 'test';
    return true;
  }

  private async call<T = Json>(mode: ProviderMode, method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>, allowStatus?: number[]) {
    const { keyId, keySecret } = this.cfg.razorpayx;
    if (!keyId || !keySecret) throw new ProviderError('razorpayx', 'RazorpayX credentials are not configured');
    return providerFetch<T>('razorpayx', {
      method,
      url: `${this.cfg.baseUrls(mode).razorpayApi}/v1${path}`,
      headers: { authorization: basicAuth(keyId, keySecret), ...headers },
      body,
      allowStatus,
    });
  }

  private account(): string {
    const acct = this.cfg.razorpayx.accountNumber;
    if (!acct) throw new ProviderError('razorpayx', 'RAZORPAYX_ACCOUNT_NO is not configured');
    return acct;
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.call(mode, 'GET', `/payouts?account_number=${encodeURIComponent(this.account())}&count=1`);
  }

  async upsertBeneficiary(
    input: { creatorId: string; name: string; email?: string | null; phone?: string | null; accountNumber: string; ifsc: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<BeneficiaryRefs> {
    const current = input.refs.razorpay ?? {};
    let contactId = current.contactId;
    if (!contactId) {
      const contact = obj(
        await this.call(mode, 'POST', '/contacts', {
          name: input.name.slice(0, 50),
          email: input.email ?? undefined,
          contact: input.phone ?? undefined,
          type: 'vendor',
          reference_id: input.creatorId,
          notes: { creatorId: input.creatorId },
        }),
      );
      contactId = str(contact.id);
      if (!contactId) throw new ProviderError('razorpayx', 'contact id missing');
    }
    let fundAccountId = current.fundAccountId;
    const fingerprint = `${input.ifsc}:${input.accountNumber.slice(-4)}`;
    if (!fundAccountId || current.fingerprint !== fingerprint) {
      const fa = obj(
        await this.call(mode, 'POST', '/fund_accounts', {
          contact_id: contactId,
          account_type: 'bank_account',
          bank_account: { name: input.name.slice(0, 120), ifsc: input.ifsc, account_number: input.accountNumber },
        }),
      );
      fundAccountId = str(fa.id);
      if (!fundAccountId) throw new ProviderError('razorpayx', 'fund account id missing');
    }
    return { ...input.refs, razorpay: { contactId, fundAccountId, fingerprint } };
  }

  async validateBank(input: { refId: string; name: string; accountNumber: string; ifsc: string; refs: BeneficiaryRefs }, mode: ProviderMode) {
    const refs = await this.upsertBeneficiary(
      { creatorId: input.refId, name: input.name, accountNumber: input.accountNumber, ifsc: input.ifsc, refs: input.refs },
      mode,
    );
    const fundAccountId = refs.razorpay?.fundAccountId;
    const res = obj(
      await this.call(mode, 'POST', '/fund_accounts/validations', {
        account_number: this.account(),
        fund_account: { id: fundAccountId },
        amount: 100,
        currency: 'INR',
        notes: { refId: input.refId },
      }),
    );
    return { ...this.fromValidation(res, input.name), refs };
  }

  fromValidation(v: Json, declaredName: string) {
    const results = obj(v.results);
    const registeredName = str(results.registered_name);
    const status = str(v.status);
    const accountStatus = str(results.account_status);
    if (status !== 'completed') {
      return { status: status === 'failed' ? ('invalid' as const) : ('pending' as const), ref: str(v.id), reason: str(v.status_details && obj(v.status_details).description) };
    }
    const valid = accountStatus === 'active';
    return {
      status: valid ? ('valid' as const) : ('invalid' as const),
      registeredName,
      nameMatchScore: registeredName ? nameMatchScore(registeredName, declaredName) : undefined,
      ref: str(v.id),
      reason: valid ? undefined : `account_status=${accountStatus ?? 'unknown'}`,
    };
  }

  async transfer(
    input: { payoutId: string; idempotencyKey: string; amountPaise: bigint; transferMode: 'IMPS' | 'NEFT'; narration: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<TransferResult> {
    const fundAccountId = input.refs.razorpay?.fundAccountId;
    if (!fundAccountId) throw new ProviderError('razorpayx', 'beneficiary fund account missing');
    const res = obj(
      await this.call(
        mode,
        'POST',
        '/payouts',
        {
          account_number: this.account(),
          fund_account_id: fundAccountId,
          amount: Number(input.amountPaise),
          currency: 'INR',
          mode: input.transferMode,
          purpose: 'payout',
          queue_if_low_balance: true,
          reference_id: input.payoutId.slice(0, 40),
          narration: narration(input.narration),
          notes: { payoutId: input.payoutId },
        },
        { 'X-Payout-Idempotency': input.idempotencyKey.replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 50) },
      ),
    );
    return this.fromPayout(res);
  }

  async getTransfer(input: { payoutId: string; providerPayoutId?: string | null }, mode: ProviderMode): Promise<TransferResult | null> {
    if (!input.providerPayoutId) return null;
    const res = await this.call(mode, 'GET', `/payouts/${encodeURIComponent(input.providerPayoutId)}`, undefined, undefined, [404]);
    return res ? this.fromPayout(obj(res)) : null;
  }

  fromPayout(p: Json): TransferResult {
    const id = str(p.id);
    if (!id) throw new ProviderError('razorpayx', 'payout id missing');
    const details = obj(p.status_details);
    return {
      providerPayoutId: id,
      status: mapRazorpayxPayoutStatus(str(p.status) ?? '') ?? 'processing',
      utr: str(p.utr),
      failureReason: str(details.description) ?? str(p.failure_reason),
    };
  }
}
