import { Inject, Injectable } from '@nestjs/common';
import { MONEY_CONFIG, type MoneyConfig, type ProviderMode } from '../money.config.js';
import { last4FromMasked } from '../domain/aadhaar.js';
import { nameMatchScore } from '../domain/name-match.js';
import { stateFromGstin } from '../domain/money-math.js';
import { mapSeeding } from './cashfree-secure-id.provider.js';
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

export const SIGNZY_PATHS = {
  pan: '/pan/fetchV2',
  panAadhaarLink: '/pan-aadhaar-link/status',
  gstin: '/gst/gstn-detailed-search',
  digilockerCreate: '/digilocker/createUrl',
  digilockerEaadhaar: '/digilocker/getEaadhaar',
  bank: '/bankaccountverification/bankaccountverifications',
  ping: '/pan/fetchV2',
} as const;

@Injectable()
export class SignzyProvider implements KycProvider {
  readonly key = 'signzy' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(_mode: ProviderMode): boolean {
    return !!this.cfg.kyc.signzyApiKey;
  }

  private async post<T = Json>(mode: ProviderMode, path: string, body: unknown, allowStatus?: number[]) {
    const key = this.cfg.kyc.signzyApiKey;
    if (!key) throw new ProviderError('signzy', 'Signzy API key is not configured');
    return providerFetch<T>('signzy', { method: 'POST', url: `${this.cfg.baseUrls(mode).signzyApi}${path}`, headers: { authorization: key }, body, allowStatus });
  }

  async ping(mode: ProviderMode): Promise<void> {
    await this.post(mode, SIGNZY_PATHS.ping, { number: 'INVALID' }, [400, 404, 409, 422]);
  }

  async verifyPan(input: { pan: string; name: string }, mode: ProviderMode): Promise<PanResult> {
    const res = obj(obj(await this.post(mode, SIGNZY_PATHS.pan, { number: input.pan, returnIndividualTaxComplianceInfo: 'true' })).result);
    const registeredName = str(res.name);
    const valid = !!registeredName;
    let seeding: PanResult['aadhaarSeeding'] = mapSeeding(res.aadhaarSeedingStatus ?? res.isAadhaarLinked);
    if (valid && seeding === 'unknown') {
      const link = obj(obj(await this.post(mode, SIGNZY_PATHS.panAadhaarLink, { panNumber: input.pan }, [404, 422])).result);
      seeding = mapSeeding(link.linkStatus ?? link.status);
    }
    const operative = str(res.panStatus ?? res.status)?.toUpperCase();
    return {
      valid,
      registeredName,
      nameMatchScore: registeredName ? nameMatchScore(registeredName, input.name) : undefined,
      panStatus: !valid ? 'invalid' : operative === 'INOPERATIVE' || seeding === 'not_linked' ? 'inoperative' : 'valid',
      aadhaarSeeding: seeding,
      ref: str(res.id) ?? str(res.requestId),
    };
  }

  async verifyGstin(input: { gstin: string }, mode: ProviderMode): Promise<GstinResult> {
    const res = obj(obj(await this.post(mode, SIGNZY_PATHS.gstin, { gstin: input.gstin })).result);
    const details = obj(res.gstnDetailed ?? res);
    const legalName = str(details.legalNameOfBusiness);
    return {
      valid: !!legalName,
      legalName,
      tradeName: str(details.tradeNameOfBusiness),
      stateCode: stateFromGstin(input.gstin),
      gstStatus: str(details.gstnStatus ?? details.gstinStatus),
      ref: str(res.id),
    };
  }

  async digilockerSession(input: { verificationId: string; redirectUrl: string }, mode: ProviderMode) {
    const res = obj(
      obj(await this.post(mode, SIGNZY_PATHS.digilockerCreate, { signup: true, redirectUrl: input.redirectUrl, redirectTime: '1', docType: ['ADHAR'], purpose: 'kyc', getScope: true, consentValidTill: Math.floor(Date.now() / 1000) + 3600 })).result,
    );
    const url = str(res.url);
    const ref = str(res.requestId);
    if (!url || !ref) throw new ProviderError('signzy', 'DigiLocker url/requestId missing');
    return { url, ref };
  }

  async digilockerFetch(input: { verificationId: string; ref?: string | null }, mode: ProviderMode): Promise<DigilockerResult> {
    if (!input.ref) return { status: 'failed', reason: 'MISSING_REQUEST_ID' };
    const res = await this.post(mode, SIGNZY_PATHS.digilockerEaadhaar, { requestId: input.ref }, [404, 409, 422]);
    if (!res) return { status: 'pending', ref: input.ref };
    const r = obj(obj(res).result);
    const last4 = last4FromMasked(str(r.maskedUid ?? r.uid));
    return { status: last4 ? 'success' : 'failed', aadhaarLast4: last4, name: str(r.name), ref: input.ref, reason: last4 ? undefined : 'AADHAAR_NOT_RETURNED' };
  }

  async verifyBank(input: { refId: string; accountNumber: string; ifsc: string; name: string }, mode: ProviderMode): Promise<BankValidationResult> {
    const res = obj(
      obj(
        await this.post(mode, SIGNZY_PATHS.bank, {
          beneficiaryAccount: input.accountNumber,
          beneficiaryIFSC: input.ifsc,
          beneficiaryName: input.name,
          nameFuzzy: 'true',
        }),
      ).result,
    );
    const active = str(res.active)?.toLowerCase() === 'yes' || res.active === true;
    const registeredName = str(obj(res.bankTransfer).beneName) ?? str(res.beneName);
    return {
      status: active ? 'valid' : str(res.reason) ? 'invalid' : 'pending',
      registeredName,
      nameMatchScore: registeredName ? nameMatchScore(registeredName, input.name) : undefined,
      ref: str(obj(res.bankTransfer).bankRRN) ?? str(res.id),
      reason: str(res.reason),
    };
  }
}
