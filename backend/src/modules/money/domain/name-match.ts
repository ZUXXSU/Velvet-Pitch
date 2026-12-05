
const HONORIFICS = new Set(['mr', 'mrs', 'ms', 'miss', 'dr', 'shri', 'smt', 'kumari', 'km', 'sri', 'm/s', 'ms.']);

export function normalizeName(name: string): string[] {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 0 && !HONORIFICS.has(t));
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + cost);
    }
    prev = cur;
  }
  return prev[b.length]!;
}

function ratio(a: string, b: string): number {
  const len = Math.max(a.length, b.length);
  return len === 0 ? 1 : 1 - levenshtein(a, b) / len;
}

export function nameMatchScore(a: string, b: string): number {
  const ta = normalizeName(a);
  const tb = normalizeName(b);
  if (!ta.length || !tb.length) return 0;
  const sorted = ratio([...ta].sort().join(' '), [...tb].sort().join(' '));
  const [short, long] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  let matched = 0;
  const used = new Set<number>();
  for (const t of short) {
    let best = -1;
    let bestScore = 0;
    long.forEach((u, idx) => {
      if (used.has(idx)) return;
      const s = t.length === 1 || u.length === 1 ? (t[0] === u[0] ? 0.9 : 0) : ratio(t, u);
      if (s > bestScore) {
        bestScore = s;
        best = idx;
      }
    });
    if (best >= 0 && bestScore >= 0.8) {
      used.add(best);
      matched += bestScore;
    }
  }
  const coverage = matched / short.length;
  const lengthPenalty = short.length / long.length;
  const tokenScore = coverage * (0.85 + 0.15 * lengthPenalty);
  return Math.round(Math.max(sorted, tokenScore) * 1000) / 1000;
}

export const NAME_MATCH_THRESHOLD = 0.8;
