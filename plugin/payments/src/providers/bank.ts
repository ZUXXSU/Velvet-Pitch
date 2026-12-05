import type { Ctx } from '../context.js';
import { bankOutcome } from '../scenarios.js';
import { upperName } from '../util.js';
import { bankName, IFSC_RE } from './common.js';

export type BankStatus = 'VALID' | 'INVALID' | 'FAILED' | 'PENDING';

export interface BankCheck {
  status: BankStatus;
  code: string;
  nameAtBank: string | null;
  bankName: string;
  nameMatchScore: number | null;
  nameMatchResult: string | null;
}

export function nameScore(a: string, b: string): number {
  const norm = (s: string) =>
    s
      .toUpperCase()
      .replace(/[^A-Z ]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length > 0 && !['MR', 'MRS', 'MS', 'DR', 'SHRI', 'SMT'].includes(t));
  const ta = norm(a);
  const tb = norm(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  if (ta.join(' ') === tb.join(' ')) return 100;
  const setB = new Set(tb);
  const common = ta.filter((t) => setB.has(t)).length;
  const initials = ta.filter((t) => !setB.has(t) && tb.some((x) => x[0] === t[0] && (x.length === 1 || t.length === 1))).length;
  const score = ((common + initials * 0.6) * 2) / (ta.length + tb.length);
  return Math.round(Math.min(1, score) * 100);
}

export function nameMatchResult(score: number): string {
  if (score >= 90) return 'DIRECT_MATCH';
  if (score >= 75) return 'GOOD_PARTIAL_MATCH';
  if (score >= 60) return 'MODERATE_PARTIAL_MATCH';
  if (score >= 40) return 'POOR_PARTIAL_MATCH';
  return 'NO_MATCH';
}

export function evaluateBank(ctx: Ctx, input: { account?: string; ifsc?: string; name?: string; provider: string }): BankCheck {
  const account = (input.account ?? '').trim();
  const ifsc = (input.ifsc ?? '').trim().toUpperCase();
  const declared = upperName(input.name);
  const bank = bankName(ifsc);
  const valid = (holder: string): BankCheck => {
    const score = nameScore(holder, declared);
    return { status: 'VALID', code: 'ACCOUNT_IS_VALID', nameAtBank: holder, bankName: bank, nameMatchScore: score, nameMatchResult: nameMatchResult(score) };
  };
  const invalid = (code: string): BankCheck => ({ status: 'INVALID', code, nameAtBank: null, bankName: bank, nameMatchScore: null, nameMatchResult: null });
  const armed = ctx.scenarios.consume(input.provider, 'bank', { account, ifsc, name: input.name });
  if (armed) {
    switch (armed.outcome) {
      case 'valid':
      case 'active':
        return valid(declared);
      case 'name_mismatch':
        return valid('SOMEONE ELSE');
      case 'pending':
        return { status: 'PENDING', code: 'RECEIVED', nameAtBank: null, bankName: bank, nameMatchScore: null, nameMatchResult: null };
      case 'failed':
        return { status: 'FAILED', code: 'SOURCE_BANK_DECLINED', nameAtBank: null, bankName: bank, nameMatchScore: null, nameMatchResult: null };
      case 'invalid_ifsc':
        return invalid('INVALID_IFSC_FAIL');
      default:
        return invalid('INVALID_ACCOUNT_FAIL');
    }
  }
  if (!IFSC_RE.test(ifsc)) return invalid('INVALID_IFSC_FAIL');
  if (!/^[A-Za-z0-9]{6,20}$/.test(account)) return invalid('INVALID_ACCOUNT_FAIL');
  const table = bankOutcome(account, ifsc);
  if (table === 'invalid_ifsc') return invalid('INVALID_IFSC_FAIL');
  if (table === 'invalid_account') return invalid('INVALID_ACCOUNT_FAIL');
  if (table === 'bank_failure') return { status: 'FAILED', code: 'SOURCE_BANK_DECLINED', nameAtBank: null, bankName: bank, nameMatchScore: null, nameMatchResult: null };
  if (table === 'pending') return { status: 'PENDING', code: 'RECEIVED', nameAtBank: null, bankName: bank, nameMatchScore: null, nameMatchResult: null };
  if (table) return valid(declared);
  if (account.endsWith('0000')) return invalid('INVALID_ACCOUNT_FAIL');
  if (account.endsWith('9999')) return valid('SOMEONE ELSE');
  if (ctx.settings.get().lenientVrs) return valid(declared);
  return invalid('INVALID_ACCOUNT_FAIL');
}
