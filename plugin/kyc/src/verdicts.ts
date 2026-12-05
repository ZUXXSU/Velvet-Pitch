import { asRecord, asString, envJson, type ScenarioDef } from '@velvet-plugin/shared';

export const KYC_SCENARIOS: ScenarioDef[] = [
  { id: 'pan_not_found', description: 'PAN lookup returns no record (target = PAN)' },
  { id: 'pan_inoperative', description: 'PAN is inoperative / not Aadhaar-seeded (target = PAN)' },
  { id: 'name_mismatch', description: 'Registered name differs from the submitted name (target = PAN or account number)' },
  { id: 'bank_invalid', description: 'Bank account validation fails (target = account number)' },
  { id: 'bank_pending', description: 'Bank validation stays pending and completes via async callback (target = account number)' },
  { id: 'digilocker_deny', description: 'DigiLocker consent is denied automatically' },
  { id: 'digilocker_approve', description: 'DigiLocker consent is approved automatically' },
  { id: 'provider_error', description: 'Respond 500 from the provider (target = PAN / GSTIN / account number)' },
];

export const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;
export const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export const MAGIC = {
  pan: { '0000': 'not_found', '1111': 'inoperative', '2222': 'name_mismatch', '3333': 'seeding_unknown_unlinked', '4444': 'seeding_unknown_linked', '5555': 'error', '6666': 'slow' },
  account: { '0000': 'not_found', '1111': 'name_mismatch', '2222': 'pending', '3333': 'error', '4444': 'closed' },
  ifsc: ['XXXX0000000', 'INVL0000000', 'ABCD0000000'],
  gstin: { '0000': 'not_found', '1111': 'cancelled', '5555': 'error' },
} as const;

export type PanOutcome = 'verified' | 'not_found' | 'inoperative' | 'name_mismatch' | 'seeding_unknown_unlinked' | 'seeding_unknown_linked' | 'error' | 'slow';
export type BankOutcome = 'valid' | 'invalid_ifsc' | 'not_found' | 'closed' | 'name_mismatch' | 'pending' | 'error';
export type GstinOutcome = 'active' | 'not_found' | 'cancelled' | 'error';

export interface PanVerdict {
  outcome: PanOutcome;
  pan: string;
  name?: string;
  firstName?: string;
  lastName?: string;
  panStatus: 'VALID' | 'INOPERATIVE' | 'INVALID';
  seeding?: 'Y' | 'N';
  linked: boolean;
  category: string;
}

export interface BankVerdict {
  outcome: BankOutcome;
  beneName?: string;
  reason?: string;
  bankName?: string;
}

export interface GstinVerdict {
  outcome: GstinOutcome;
  legalName?: string;
  tradeName?: string;
  status?: 'Active' | 'Cancelled';
  constitution: string;
  registrationDate: string;
  address: string;
}

export interface Override {
  kind: 'pan' | 'bank' | 'gstin';
  key: string;
  outcome: string;
  name?: string;
}

const SEED_PAN_NAMES: Record<string, string> = {
  ABCPA1234A: 'AARAV MEHTA',
  BCDPB2345B: 'DIYA SHARMA',
  CDEPC3456C: 'KABIR NAIR',
  DEFPD4567D: 'ISHA REDDY',
  AAACH1234H: 'VELVET PITCH PRIVATE LIMITED',
};

const PAN_CATEGORY: Record<string, string> = {
  P: 'Individual',
  C: 'Company',
  H: 'HUF',
  F: 'Firm',
  A: 'Association of Persons',
  T: 'Trust',
  B: 'Body of Individuals',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
};

const BANKS: Record<string, string> = {
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  SBIN: 'State Bank of India',
  UTIB: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  YESB: 'Yes Bank',
  PUNB: 'Punjab National Bank',
  BARB: 'Bank of Baroda',
};

export class VerdictEngine {
  private overrides = new Map<string, Override>();
  private readonly seedNames: Record<string, string>;
  private readonly defaultName: string;

  constructor() {
    this.seedNames = { ...SEED_PAN_NAMES, ...envJson<Record<string, string>>('KYC_PAN_NAMES', {}) };
    this.defaultName = (process.env.KYC_DEFAULT_PAN_NAME ?? 'VELVET TEST USER').toUpperCase();
  }

  setOverride(o: Override): Override {
    const entry = { ...o, key: o.key.toUpperCase() };
    this.overrides.set(`${entry.kind}:${entry.key}`, entry);
    return entry;
  }

  clearOverride(kind?: string, key?: string): number {
    if (!kind) {
      const n = this.overrides.size;
      this.overrides.clear();
      return n;
    }
    return this.overrides.delete(`${kind}:${(key ?? '').toUpperCase()}`) ? 1 : 0;
  }

  listOverrides(): Override[] {
    return [...this.overrides.values()];
  }

  restore(items: unknown): void {
    this.overrides = new Map(
      (Array.isArray(items) ? items : [])
        .map(asRecord)
        .filter((o) => asString(o.kind) && asString(o.key) && asString(o.outcome))
        .map((o) => [`${String(o.kind)}:${String(o.key).toUpperCase()}`, { kind: o.kind as Override['kind'], key: String(o.key).toUpperCase(), outcome: String(o.outcome), name: asString(o.name) }]),
    );
  }

  private override(kind: Override['kind'], key: string): Override | undefined {
    return this.overrides.get(`${kind}:${key.toUpperCase()}`);
  }

  pan(panRaw: string, submittedName?: string, forced?: PanOutcome): PanVerdict {
    const pan = panRaw.toUpperCase();
    const ov = this.override('pan', pan);
    const digits = pan.slice(5, 9);
    const outcome: PanOutcome = forced ?? (ov?.outcome as PanOutcome | undefined) ?? ((MAGIC.pan as Record<string, PanOutcome>)[digits] ?? 'verified');
    const baseName = (ov?.name ?? this.seedNames[pan] ?? submittedName ?? this.defaultName).toUpperCase().trim();
    const name = outcome === 'name_mismatch' ? 'RAJESH KUMAR VERMA' : baseName;
    const [firstName, ...rest] = name.split(/\s+/);
    const category = PAN_CATEGORY[pan[3] ?? 'P'] ?? 'Individual';
    if (outcome === 'not_found') return { outcome, pan, panStatus: 'INVALID', linked: false, category };
    const inoperative = outcome === 'inoperative';
    return {
      outcome,
      pan,
      name,
      firstName,
      lastName: rest.join(' ') || undefined,
      panStatus: inoperative ? 'INOPERATIVE' : 'VALID',
      seeding: outcome === 'seeding_unknown_linked' || outcome === 'seeding_unknown_unlinked' ? undefined : inoperative ? 'N' : 'Y',
      linked: !(inoperative || outcome === 'seeding_unknown_unlinked'),
      category,
    };
  }

  bank(accountRaw: string, ifscRaw: string, submittedName: string | undefined, forced?: BankOutcome): BankVerdict {
    const account = accountRaw.replace(/\s/g, '');
    const ifsc = ifscRaw.toUpperCase().trim();
    const ov = this.override('bank', account) ?? this.override('bank', `${account}@${ifsc}`);
    let outcome: BankOutcome | undefined = forced ?? (ov?.outcome as BankOutcome | undefined);
    if (!outcome) {
      if (!IFSC_RE.test(ifsc) || (MAGIC.ifsc as readonly string[]).includes(ifsc) || ifsc.startsWith('XXXX')) outcome = 'invalid_ifsc';
      else if (!/^\d{6,18}$/.test(account)) outcome = 'not_found';
      else outcome = (MAGIC.account as Record<string, BankOutcome>)[account.slice(-4)] ?? 'valid';
    }
    const bankName = BANKS[ifsc.slice(0, 4)] ?? `${ifsc.slice(0, 4)} Bank`;
    const name = (ov?.name ?? submittedName ?? this.defaultName).toUpperCase().trim();
    switch (outcome) {
      case 'invalid_ifsc':
        return { outcome, reason: 'Invalid IFSC code', bankName };
      case 'not_found':
        return { outcome, reason: 'Invalid account number', bankName };
      case 'closed':
        return { outcome, reason: 'Account is closed or blocked', bankName };
      case 'name_mismatch':
        return { outcome, beneName: 'SURESH PATEL', bankName };
      default:
        return { outcome, beneName: name, bankName };
    }
  }

  gstin(gstinRaw: string, forced?: GstinOutcome): GstinVerdict {
    const gstin = gstinRaw.toUpperCase();
    const ov = this.override('gstin', gstin);
    const pan = gstin.slice(2, 12);
    const outcome: GstinOutcome = forced ?? (ov?.outcome as GstinOutcome | undefined) ?? (!GSTIN_RE.test(gstin) ? 'not_found' : ((MAGIC.gstin as Record<string, GstinOutcome>)[pan.slice(5, 9)] ?? 'active'));
    const base = { constitution: pan[3] === 'C' ? 'Private Limited Company' : pan[3] === 'F' ? 'Partnership' : 'Proprietorship', registrationDate: '01/07/2017', address: 'Floor 4, Velvet Pitch Tower, Bandra Kurla Complex, Mumbai, Maharashtra, 400051' };
    if (outcome === 'not_found' || outcome === 'error') return { outcome, ...base };
    const legal = (ov?.name ?? this.seedNames[pan] ?? 'VELVET TEST BRAND PRIVATE LIMITED').toUpperCase();
    return { outcome, legalName: legal, tradeName: legal.replace(/ PRIVATE LIMITED$/, ''), status: outcome === 'cancelled' ? 'Cancelled' : 'Active', ...base };
  }
}
