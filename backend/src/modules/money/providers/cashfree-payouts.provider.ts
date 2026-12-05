import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { mapCashfreeTransferStatus } from '../domain/state-machines.js';
import { nameMatchScore } from '../domain/name-match.js';
import { cashfreeSignature } from './cashfree-auth.js';
import { cfId } from './cashfree-pg.gateway.js';
import { narration, obj, paiseToRupeeNumber, providerFetch, str } from './http.js';
import { ProviderError, type BankValidationResult, type BeneficiaryRefs, type PayoutProvider, type TransferResult } from './provider.types.js';

type Json = Record<string, unknown>;
const PAYOUT_API_VERSION = '2024-01-01';

@Injectable()
export class CashfreePayoutsProvider implements PayoutProvider {
  readonly key = 'cashfree' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(_mode: ProviderMode): boolean {
    return !!this.cfg.cashfree.payoutClientId && !!this.cfg.cashfree.payoutClientSecret;
  }

  private headers(): Record<string, string> {
    const { payoutClientId, payoutClientSecret, payoutPublicKey } = this.cfg.cashfree;
    if (!payoutClientId || !payoutClientSecret) throw new ProviderError('cashfree_payouts', 'Cashfree Payouts credentials are not configured');
    const h: Record<string, string> = { 'x-client-id': payoutClientId, 'x-client-secret': payoutClientSecret, 'x-api-version': PAYOUT_API_VERSION };
    const sig = cashfreeSignature(payoutClientId, payoutPublicKey);
    if (sig) h['x-cf-signature'] = sig;
    return h;
  }

  private async call<T = Json>(mode: ProviderMode, method: 'GET' | 'POST', path: string, body?: unknown, query?: Record<string, string>, allowStatus?: number[]) {
    return providerFetch<T>('cashfree_payouts', {
      method,
      url: `${this.cfg.baseUrls(mode).cashfreePayout}${path}`,
      headers: this.headers(),
      query,
      body,
      allowStatus,
    });
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.call(mode, 'GET', '/beneficiary', undefined, { beneficiary_id: 'velvet_health_probe' }, [404]);
  }

  async upsertBeneficiary(
    input: { creatorId: string; name: string; email?: string | null; phone?: string | null; accountNumber: string; ifsc: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<BeneficiaryRefs> {
    const fingerprint = `${input.ifsc}:${input.accountNumber.slice(-4)}`;
    const current = input.refs.cashfree ?? {};
    if (current.beneficiaryId && current.fingerprint === fingerprint) return input.refs;
    const beneficiaryId = cfId(`hc_${input.creatorId.replace(/-/g, '')}_${input.accountNumber.slice(-4)}${input.ifsc.slice(0, 4)}`, 50);
    const existing = await this.call(mode, 'GET', '/beneficiary', undefined, { beneficiary_id: beneficiaryId }, [404]);
    if (!existing) {
      const phone = input.phone?.replace(/\D/g, '').slice(-10);
      await this.call(mode, 'POST', '/beneficiary', {
        beneficiary_id: beneficiaryId,
        beneficiary_name: input.name.replace(/[^A-Za-z .]/g, ' ').trim().slice(0, 100),
        beneficiary_instrument_details: { bank_account_number: input.accountNumber, bank_ifsc: input.ifsc },
        beneficiary_contact_details: {
          beneficiary_email: input.email ?? undefined,
          beneficiary_phone: phone && phone.length === 10 ? phone : undefined,
          beneficiary_country_code: phone ? '+91' : undefined,
        },
      });
    }
    return { ...input.refs, cashfree: { beneficiaryId, fingerprint } };
  }

  async validateBank(
    input: { refId: string; name: string; accountNumber: string; ifsc: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<BankValidationResult & { refs: BeneficiaryRefs }> {
    const res = await verifyBankViaSecureId(this.cfg, mode, input);
    return { ...res, refs: input.refs };
  }

  async transfer(
    input: { payoutId: string; idempotencyKey: string; amountPaise: bigint; transferMode: 'IMPS' | 'NEFT'; narration: string; refs: BeneficiaryRefs },
    mode: ProviderMode,
  ): Promise<TransferResult> {
    const beneficiaryId = input.refs.cashfree?.beneficiaryId;
    if (!beneficiaryId) throw new ProviderError('cashfree_payouts', 'beneficiary missing');
    const transferId = cfId(input.idempotencyKey.replace(/-/g, ''), 40);
    const res = await this.call(
      mode,
      'POST',
      '/transfers',
      {
        transfer_id: transferId,
        transfer_amount: paiseToRupeeNumber(input.amountPaise),
        transfer_currency: 'INR',
        transfer_mode: input.transferMode.toLowerCase(),
        beneficiary_details: { beneficiary_id: beneficiaryId },
        transfer_remarks: narration(input.narration, 70),
      },
      undefined,
      [409],
    );
    if (!res) {
      const existing = await this.getTransfer({ payoutId: input.payoutId, providerPayoutId: transferId }, mode);
      if (existing) return existing;
      throw new ProviderError('cashfree_payouts', 'duplicate transfer id but transfer not found');
    }
    return this.fromTransfer(obj(res), transferId);
  }

  async getTransfer(input: { payoutId: string; providerPayoutId?: string | null }, mode: ProviderMode): Promise<TransferResult | null> {
    if (!input.providerPayoutId) return null;
    const res = await this.call(mode, 'GET', '/transfers', undefined, { transfer_id: input.providerPayoutId }, [404]);
    return res ? this.fromTransfer(obj(res), input.providerPayoutId) : null;
  }

  fromTransfer(t: Json, fallbackId: string): TransferResult {
    return {
      providerPayoutId: str(t.transfer_id) ?? fallbackId,
      status: mapCashfreeTransferStatus(str(t.status) ?? '') ?? 'processing',
      utr: str(t.transfer_utr),
      failureReason: str(t.status_description),
    };
  }
}

export async function verifyBankViaSecureId(
  cfg: MoneyConfig,
  mode: ProviderMode,
  input: { name: string; accountNumber: string; ifsc: string },
): Promise<BankValidationResult> {
  const id = cfg.cashfree.verificationClientId;
  const secret = cfg.cashfree.verificationClientSecret;
  if (!id || !secret) throw new ProviderError('cashfree_verification', 'Cashfree Secure ID credentials are not configured');
  const headers: Record<string, string> = { 'x-client-id': id, 'x-client-secret': secret };
  const sig = cashfreeSignature(id, cfg.cashfree.payoutPublicKey);
  if (sig) headers['x-cf-signature'] = sig;
  const res = obj(
    await providerFetch('cashfree_verification', {
      method: 'POST',
      url: `${cfg.baseUrls(mode).cashfreeVerification}/bank-account/sync`,
      headers,
      body: { bank_account: input.accountNumber, ifsc: input.ifsc, name: input.name },
    }),
  );
  const accountStatus = str(res.account_status);
  const registeredName = str(res.name_at_bank);
  const ref = str(res.reference_id);
  if (accountStatus === 'VALID') {
    return { status: 'valid', registeredName, nameMatchScore: registeredName ? nameMatchScore(registeredName, input.name) : undefined, ref };
  }
  if (accountStatus === 'INVALID') return { status: 'invalid', registeredName, ref, reason: str(res.account_status_code) };
  return { status: 'pending', ref, reason: str(res.account_status_code) };
}
