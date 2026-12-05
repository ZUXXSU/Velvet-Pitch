const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function belowHundred(n: number): string {
  if (n < 20) return ONES[n]!;
  const t = TENS[Math.floor(n / 10)]!;
  const o = ONES[n % 10]!;
  return o ? `${t} ${o}` : t;
}

function belowThousand(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} Hundred`);
  if (rest) parts.push(belowHundred(rest));
  return parts.join(' ');
}

export function integerToIndianWords(value: bigint): string {
  if (value === 0n) return 'Zero';
  let n = value < 0n ? -value : value;
  const parts: string[] = [];
  const crore = n / 10_000_000n;
  n %= 10_000_000n;
  const lakh = n / 100_000n;
  n %= 100_000n;
  const thousand = n / 1_000n;
  n %= 1_000n;
  if (crore > 0n) parts.push(`${crore >= 1000n ? integerToIndianWords(crore) : belowThousand(Number(crore))} Crore`);
  if (lakh > 0n) parts.push(`${belowHundred(Number(lakh))} Lakh`);
  if (thousand > 0n) parts.push(`${belowHundred(Number(thousand))} Thousand`);
  if (n > 0n) parts.push(belowThousand(Number(n)));
  return `${value < 0n ? 'Minus ' : ''}${parts.join(' ')}`;
}

export function paiseToWords(paise: bigint): string {
  const rupees = paise / 100n;
  const p = paise % 100n;
  const r = `Rupees ${integerToIndianWords(rupees)}`;
  return p > 0n ? `${r} and ${integerToIndianWords(p)} Paise Only` : `${r} Only`;
}
