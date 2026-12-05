import { obj, str, type Json } from '../util.js';

export interface PayChoice {
  outcome: 'success' | 'fail' | 'dismiss' | 'drop';
  reason?: string;
  method: string;
  vpa?: string;
  card?: { number: string; name?: string; expiry?: string; cvv?: string };
  bank?: string;
  wallet?: string;
  email?: string;
  contact?: string;
}

export function parseChoice(b: Json, defaultMethod = 'upi'): PayChoice {
  const outcomeRaw = str(b.outcome)?.toLowerCase();
  const outcome = outcomeRaw === 'fail' || outcomeRaw === 'dismiss' || outcomeRaw === 'drop' ? outcomeRaw : 'success';
  const method = (str(b.method) ?? defaultMethod).toLowerCase();
  const cardIn = obj(b.card);
  const cardNumber = (str(cardIn.number) ?? str(b.card_number) ?? '').replace(/\D/g, '');
  return {
    outcome,
    reason: str(b.reason),
    method,
    vpa: str(b.vpa)?.trim().toLowerCase() ?? str(b.upi_id)?.trim().toLowerCase(),
    card: cardNumber ? { number: cardNumber, name: str(cardIn.name), expiry: str(cardIn.expiry), cvv: str(cardIn.cvv) } : undefined,
    bank: str(b.bank),
    wallet: str(b.wallet),
    email: str(b.email),
    contact: str(b.contact),
  };
}

export function cardNetwork(num: string): string {
  if (/^4/.test(num)) return 'Visa';
  if (/^(5[1-5]|2[2-7])/.test(num)) return 'MasterCard';
  if (/^(60|65|81|82|508|353|356)/.test(num)) return 'RuPay';
  if (/^3[47]/.test(num)) return 'American Express';
  if (/^36|^30|^38/.test(num)) return 'Diners Club';
  return 'Unknown';
}

export function cardIssuer(num: string): string {
  if (num.startsWith('4100') || num.startsWith('5305')) return 'HDFC';
  if (num.startsWith('5555')) return 'ICIC';
  if (num.startsWith('6527')) return 'SBIN';
  return 'UTIB';
}

export function isInternationalCard(num: string): boolean {
  return ['5555555555554444', '5105105105105100', '4012888888881881'].includes(num);
}

export const NETBANKING_BANKS = ['HDFC', 'ICIC', 'SBIN', 'UTIB', 'KKBK', 'YESB'];

const BANKS: Record<string, string> = {
  HDFC: 'HDFC Bank',
  ICIC: 'ICICI Bank',
  SBIN: 'State Bank of India',
  YESB: 'Yes Bank',
  UTIB: 'Axis Bank',
  KKBK: 'Kotak Mahindra Bank',
  CITI: 'Citibank',
  CNRB: 'Canara Bank',
  CNRR: 'Canara Bank',
  PUNB: 'Punjab National Bank',
  BARB: 'Bank of Baroda',
  IDFB: 'IDFC First Bank',
  INDB: 'IndusInd Bank',
  RATN: 'RBL Bank',
};

export function bankName(ifsc: string | undefined): string {
  if (!ifsc) return 'Unknown Bank';
  return BANKS[ifsc.slice(0, 4).toUpperCase()] ?? `${ifsc.slice(0, 4).toUpperCase()} Bank`;
}

export const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;
export const VPA_RE = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/;
