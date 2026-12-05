import { randomUUID } from 'node:crypto';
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

export const IDFY_TASKS = {
  pan: '/tasks/sync/verify_with_source/ind_pan',
  panAadhaarLink: '/tasks/sync/verify_with_source/ind_pan_aadhaar_link',
  gstin: '/tasks/sync/verify_with_source/ind_gst_certificate',
  bank: '/tasks/sync/verify_with_source/validate_bank_account',
  digilockerCreate: '/tasks/async/ind_digilocker_fetch_documents',
  taskResult: '/tasks',
} as const;

@Injectable()
export class IdfyProvider implements KycProvider {
  readonly key = 'idfy' as const;

  constructor(@Inject(MONEY_CONFIG) private readonly cfg: MoneyConfig) {}

  configured(_mode: ProviderMode): boolean {
    return !!this.cfg.kyc.idfyAccountId && !!this.cfg.kyc.idfyApiKey;
  }

  private headers(): Record<string, string> {
    const { idfyAccountId, idfyApiKey } = this.cfg.kyc;
    if (!idfyAccountId || !idfyApiKey) throw new ProviderError('idfy', 'IDfy credentials are not configured');
    return { 'account-id': idfyAccountId, 'api-key': idfyApiKey };
  }

  private async task(mode: ProviderMode, path: string, data: Json, allowStatus?: number[]): Promise<Json | null> {
    return providerFetch<Json>('idfy', {
      method: 'POST',
      url: `${this.cfg.baseUrls(mode).idfyApi}${path}`,
      headers: this.headers(),
      body: { task_id: randomUUID(), group_id: randomUUID(), data },
      allowStatus,
    });
  }

  private sourceOutput(res: Json | null): Json {
    return obj(obj(res?.result).source_output);
  }

  async ping(mode: ProviderMode): Promise<void> {
    await providerFetch('idfy', { method: 'GET', url: `${this.cfg.baseUrls(mode).idfyApi}${IDFY_TASKS.taskResult}`, headers: this.headers(), query: { request_id: randomUUID() }, allowStatus: [400, 404] });
  }

  async verifyPan(input: { pan: string; name: string }, mode: ProviderMode): Promise<PanResult> {
    const res = await this.task(mode, IDFY_TASKS.pan, { id_number: input.pan, full_name: input.name });
    const out = this.sourceOutput(res);
    const valid = str(out.pan_status)?.toLowerCase().includes('valid') === true || out.status === 'id_found';
    const registeredName = str(out.name_on_card) ?? str(out.full_name);
    let seeding = mapSeeding(out.aadhaar_seeding_status);
    if (valid && seeding === 'unknown') {
      const link = this.sourceOutput(await this.task(mode, IDFY_TASKS.panAadhaarLink, { pan_number: input.pan }, [404, 422]));
      seeding = mapSeeding(link.status === 'id_found' ? (link.is_linked ?? link.link_status) : undefined);
    }
    const inoperative = str(out.pan_status)?.toLowerCase().includes('inoperative') === true;
    return {
      valid,
      registeredName,
      nameMatchScore: registeredName ? nameMatchScore(registeredName, input.name) : undefined,
      panStatus: !valid ? 'invalid' : inoperative || seeding === 'not_linked' ? 'inoperative' : 'valid',
      aadhaarSeeding: seeding,
      ref: str(res?.request_id),
    };
  }

  async verifyGstin(input: { gstin: string }, mode: ProviderMode): Promise<GstinResult> {
    const res = await this.task(mode, IDFY_TASKS.gstin, { gstin: input.gstin });
    const out = this.sourceOutput(res);
    return {
      valid: out.status === 'id_found',
      legalName: str(out.legal_name),
      tradeName: str(out.trade_name),
      stateCode: stateFromGstin(input.gstin),
      gstStatus: str(out.gstin_status),
      ref: str(res?.request_id),
    };
  }

  async digilockerSession(input: { verificationId: string; redirectUrl: string }, mode: ProviderMode) {
    const res = await this.task(mode, IDFY_TASKS.digilockerCreate, {
      reference_id: input.verificationId,
      redirect_url: input.redirectUrl,
      doc_type: ['ADHAR'],
      aadhaar_xml: false,
    });
    const requestId = str(res?.request_id);
    if (!requestId) throw new ProviderError('idfy', 'DigiLocker request_id missing');
    const url = str(obj(res?.result).redirect_url) ?? str(res?.redirect_url) ?? (await this.pollRedirect(mode, requestId));
    if (!url) throw new ProviderError('idfy', 'DigiLocker redirect url missing');
    return { url, ref: requestId };
  }

  private async pollRedirect(mode: ProviderMode, requestId: string): Promise<string | undefined> {
    for (let i = 0; i < 5; i++) {
      const tasks = await this.result(mode, requestId);
      const url = str(obj(tasks?.result).redirect_url);
      if (url) return url;
      await new Promise((r) => setTimeout(r, 600));
    }
    return undefined;
  }

  private async result(mode: ProviderMode, requestId: string): Promise<Json | undefined> {
    const res = await providerFetch<unknown>('idfy', {
      method: 'GET',
      url: `${this.cfg.baseUrls(mode).idfyApi}${IDFY_TASKS.taskResult}`,
      headers: this.headers(),
      query: { request_id: requestId },
      allowStatus: [404],
    });
    return Array.isArray(res) ? (res[0] as Json | undefined) : (res as Json | undefined);
  }

  async digilockerFetch(input: { verificationId: string; ref?: string | null }, mode: ProviderMode): Promise<DigilockerResult> {
    if (!input.ref) return { status: 'failed', reason: 'MISSING_REQUEST_ID' };
    const task = await this.result(mode, input.ref);
    if (!task) return { status: 'pending', ref: input.ref };
    const status = str(task.status);
    if (status === 'in_progress' || status === 'pending') return { status: 'pending', ref: input.ref };
    if (status !== 'completed') return { status: 'failed', ref: input.ref, reason: status ?? 'UNKNOWN' };
    const docs = obj(obj(task.result).documents ?? obj(task.result).source_output);
    const aadhaar = obj(docs.aadhaar ?? docs.ADHAR ?? docs);
    const last4 = last4FromMasked(str(aadhaar.masked_aadhaar ?? aadhaar.uid ?? aadhaar.id_number));
    return { status: last4 ? 'success' : 'failed', aadhaarLast4: last4, name: str(aadhaar.name), ref: input.ref, reason: last4 ? undefined : 'AADHAAR_NOT_RETURNED' };
  }

  async verifyBank(input: { refId: string; accountNumber: string; ifsc: string; name: string }, mode: ProviderMode): Promise<BankValidationResult> {
    const res = await this.task(mode, IDFY_TASKS.bank, { bank_account_no: input.accountNumber, bank_ifsc_code: input.ifsc, nf_verification: false });
    const out = obj(obj(res?.result));
    const status = str(out.status);
    const registeredName = str(out.name_at_bank);
    return {
      status: status === 'id_found' && out.account_exists !== 'NO' ? 'valid' : status === 'id_not_found' ? 'invalid' : 'pending',
      registeredName,
      nameMatchScore: registeredName ? nameMatchScore(registeredName, input.name) : undefined,
      ref: str(res?.request_id),
      reason: str(out.message),
    };
  }
}
