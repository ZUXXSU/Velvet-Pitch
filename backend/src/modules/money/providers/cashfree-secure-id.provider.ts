import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { last4FromMasked } from '../domain/aadhaar.js';
import { nameMatchScore } from '../domain/name-match.js';
import { stateFromGstin } from '../domain/money-math.js';
import { cashfreeSignature } from './cashfree-auth.js';
import { verifyBankViaSecureId } from './cashfree-payouts.provider.js';
import { cfId } from './cashfree-pg.gateway.js';
import { obj, providerFetch, str } from './http.js';
import {
  ProviderError,
  type BankValidationResult,
  type DigilockerResult,
  type GstinResult,
  type KycProvider,
  type PanResult,
} from './provider.types.js';

type Json = Record<string, unknown>;

export function mapSeeding(v: unknown): PanResult['aadhaarSeeding'] {
  const s = String(v ?? '').toUpperCase();
  if (s === 'Y' || s === 'LINKED' || s === 'TRUE') return 'linked';
  if (s === 'N' || s === 'NOT_LINKED' || s === 'FALSE') return 'not_linked';
  return 'unknown';
}

@Injectable()
export class CashfreeSecureIdProvider implements KycProvider {
  readonly key = 'cashfree' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(_mode: ProviderMode): boolean {
    return !!this.cfg.cashfree.verificationClientId && !!this.cfg.cashfree.verificationClientSecret;
  }

  private async call<T = Json>(mode: ProviderMode, method: 'GET' | 'POST', path: string, body?: unknown, query?: Record<string, string>, allowStatus?: number[]) {
    const id = this.cfg.cashfree.verificationClientId;
    const secret = this.cfg.cashfree.verificationClientSecret;
    if (!id || !secret) throw new ProviderError('cashfree_verification', 'Cashfree Secure ID credentials are not configured');
    const headers: Record<string, string> = { 'x-client-id': id, 'x-client-secret': secret };
    const sig = cashfreeSignature(id, this.cfg.cashfree.payoutPublicKey);
    if (sig) headers['x-cf-signature'] = sig;
    return providerFetch<T>('cashfree_verification', {
      method,
      url: `${this.cfg.baseUrls(mode).cashfreeVerification}${path}`,
      headers,
      query,
      body,
      allowStatus,
    });
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.call(mode, 'GET', '/digilocker', undefined, { verification_id: 'velvet_health_probe' }, [400, 404, 422]);
  }

  async verifyPan(input: { pan: string; name: string }, mode: ProviderMode): Promise<PanResult> {
    const res = obj(await this.call(mode, 'POST', '/pan', { pan: input.pan, name: input.name }));
    const valid = res.valid === true || str(res.pan_status) === 'VALID' || str(res.status) === 'VALID';
    const registeredName = str(res.registered_name) ?? str(res.name_provided);
    const seeding = mapSeeding(res.aadhaar_seeding_status);
    const providerScore = Number(res.name_match_score);
    return {
      valid,
      registeredName,
      nameMatchScore: Number.isFinite(providerScore) ? providerScore / 100 : registeredName ? nameMatchScore(registeredName, input.name) : undefined,
      panStatus: !valid ? 'invalid' : seeding === 'not_linked' || str(res.pan_status) === 'INOPERATIVE' ? 'inoperative' : 'valid',
      aadhaarSeeding: seeding,
      ref: str(res.reference_id),
    };
  }

  async verifyGstin(input: { gstin: string }, mode: ProviderMode): Promise<GstinResult> {
    const res = obj(await this.call(mode, 'POST', '/gstin', { GSTIN: input.gstin }));
    return {
      valid: res.valid === true,
      legalName: str(res.legal_name_of_business),
      tradeName: str(res.trade_name_of_business),
      stateCode: stateFromGstin(input.gstin),
      gstStatus: str(res.gst_in_status),
      ref: str(res.reference_id),
    };
  }

  async digilockerSession(input: { verificationId: string; redirectUrl: string }, mode: ProviderMode) {
    const res = obj(
      await this.call(mode, 'POST', '/digilocker', {
        verification_id: cfId(input.verificationId, 50),
        document_requested: ['AADHAAR'],
        redirect_url: input.redirectUrl,
        user_flow: 'signup',
      }),
    );
    const url = str(res.url);
    if (!url) throw new ProviderError('cashfree_verification', 'DigiLocker url missing');
    return { url, ref: str(res.reference_id) ?? input.verificationId };
  }

  async digilockerFetch(input: { verificationId: string }, mode: ProviderMode): Promise<DigilockerResult> {
    const vid = cfId(input.verificationId, 50);
    const status = obj(await this.call(mode, 'GET', '/digilocker', undefined, { verification_id: vid }));
    const s = str(status.status);
    if (s === 'PENDING') return { status: 'pending', ref: str(status.reference_id) };
    if (s !== 'AUTHENTICATED') return { status: 'failed', ref: str(status.reference_id), reason: s ?? 'UNKNOWN' };
    const doc = obj(await this.call(mode, 'GET', '/digilocker/document/AADHAAR', undefined, { verification_id: vid }));
    const last4 = last4FromMasked(str(doc.uid));
    return { status: last4 ? 'success' : 'failed', aadhaarLast4: last4, name: str(doc.name), ref: str(doc.reference_id) ?? str(status.reference_id), reason: last4 ? undefined : 'AADHAAR_NOT_RETURNED' };
  }

  verifyBank(input: { refId: string; accountNumber: string; ifsc: string; name: string }, mode: ProviderMode): Promise<BankValidationResult> {
    return verifyBankViaSecureId(this.cfg, mode, input);
  }
}
