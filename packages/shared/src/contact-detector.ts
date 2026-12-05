export type ContactFindingType =
  | 'phone'
  | 'digits'
  | 'email'
  | 'email_obfuscated'
  | 'url'
  | 'messaging_link'
  | 'upi'
  | 'handle'
  | 'keyword';

export interface ContactFinding {
  type: ContactFindingType;
  value: string;
  start: number;
  end: number;
  score: number;
  obfuscated: boolean;
}

export type ContactAction = 'allow' | 'mask' | 'review';

export interface ContactScanResult {
  findings: ContactFinding[];
  score: number;
  hasContact: boolean;
  action: ContactAction;
  masked: string;
  normalized: string;
}

export interface ContactScanOptions {
  allowHandles?: readonly string[];
  allowDomains?: readonly string[];
  maskToken?: string;
  detectHandles?: boolean;
  detectGenericUrls?: boolean;
}

export const DEFAULT_MASK_TOKEN = '[contact removed]';

interface MChar {
  c: string;
  s: number;
  e: number;
}

class MappedText {
  constructor(public chars: MChar[]) {}

  static from(text: string): MappedText {
    const chars: MChar[] = [];
    let i = 0;
    for (const cp of text) {
      chars.push({ c: cp, s: i, e: i + cp.length });
      i += cp.length;
    }
    return new MappedText(chars);
  }

  toString(): string {
    return this.chars.map((x) => x.c).join('');
  }

  mapChars(fn: (c: string) => string): MappedText {
    const out: MChar[] = [];
    for (const ch of this.chars) {
      const r = fn(ch.c);
      for (const nc of r) out.push({ c: nc, s: ch.s, e: ch.e });
    }
    return new MappedText(out);
  }

  replace(re: RegExp, replacer: (match: RegExpExecArray) => string): MappedText {
    const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
    const g = new RegExp(re.source, flags);
    const offsets: number[] = [];
    let acc = 0;
    for (let i = 0; i < this.chars.length; i++) {
      offsets.push(acc);
      acc += this.chars[i]!.c.length;
    }
    offsets.push(acc);
    const offToIdx = new Map<number, number>();
    offsets.forEach((o, idx) => offToIdx.set(o, idx));

    const str = this.toString();
    const out: MChar[] = [];
    let lastIdx = 0;
    let m: RegExpExecArray | null;
    while ((m = g.exec(str)) !== null) {
      if (m[0].length === 0) {
        g.lastIndex++;
        continue;
      }
      const startIdx = offToIdx.get(m.index);
      const endIdx = offToIdx.get(m.index + m[0].length);
      if (startIdx === undefined || endIdx === undefined) continue;
      for (let i = lastIdx; i < startIdx; i++) out.push(this.chars[i]!);
      const s = this.chars[startIdx]!.s;
      const e = this.chars[endIdx - 1]!.e;
      const rep = replacer(m);
      for (const nc of rep) out.push({ c: nc, s, e });
      lastIdx = endIdx;
    }
    for (let i = lastIdx; i < this.chars.length; i++) out.push(this.chars[i]!);
    return new MappedText(out);
  }

  sourceSpan(start: number, end: number): { s: number; e: number } {
    let acc = 0;
    let s = -1;
    let e = -1;
    for (const ch of this.chars) {
      const next = acc + ch.c.length;
      if (s === -1 && next > start) s = ch.s;
      if (acc < end) e = ch.e;
      acc = next;
      if (acc >= end && s !== -1) break;
    }
    return { s: Math.max(0, s), e: Math.max(0, e) };
  }
}

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF\u00AD\u180E]/;

const DEVANAGARI_DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
};

const HOMOGLYPHS: Record<string, string> = {
  'o': 'o',
};

const NUMBER_WORDS: Record<string, string> = {
  zero: '0', oh: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9',
  shunya: '0', shoonya: '0', sunya: '0', ek: '1', do: '2', doh: '2', teen: '3', tin: '3', char: '4', chaar: '4', chār: '4',
  paanch: '5', panch: '5', paach: '5', chhe: '6', chhah: '6', chah: '6', che: '6', chheh: '6', saat: '7', sat: '7',
  aath: '8', ath: '8', nau: '9', nao: '9', no: '9',
  'शून्य': '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4', 'पांच': '5', 'पाँच': '5', 'छह': '6', 'छः': '6', 'छ': '6',
  'सात': '7', 'आठ': '8', 'नौ': '9',
};

const MULTIPLIERS: Record<string, number> = { double: 2, triple: 3, dabal: 2, 'डबल': 2, 'ट्रिपल': 3 };

const NUMBER_TOKEN = `(?:${[...Object.keys(NUMBER_WORDS), ...Object.keys(MULTIPLIERS)]
  .sort((a, b) => b.length - a.length)
  .map(escapeRe)
  .join('|')}|\\d)`;
const NUMBER_RUN_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])${NUMBER_TOKEN}(?:[\\s,.\\-_/|]*${NUMBER_TOKEN}){3,}(?![\\p{L}\\p{N}])`,
  'giu',
);
const NUMBER_TOKEN_RE = new RegExp(NUMBER_TOKEN, 'giu');

const EMAIL_PROVIDERS = [
  'gmail',
  'googlemail',
  'yahoo',
  'ymail',
  'outlook',
  'hotmail',
  'live',
  'rediffmail',
  'rediff',
  'icloud',
  'protonmail',
  'proton',
  'zoho',
  'aol',
];

const UPI_HANDLES = [
  'okaxis', 'oksbi', 'okhdfcbank', 'okicici', 'ybl', 'ibl', 'axl', 'paytm', 'pthdfc', 'ptsbi', 'ptyes', 'ptaxis', 'upi', 'apl',
  'yapl', 'rapl', 'ikwik', 'freecharge', 'jupiteraxis', 'kotak', 'kmbl', 'hdfcbank', 'icici', 'sbi', 'axisbank', 'axisb', 'airtel',
  'fbl', 'naviaxis', 'waaxis', 'wahdfcbank', 'wasbi', 'waicici', 'idfcbank', 'indus', 'federal', 'barodampay', 'aubank', 'dbs',
  'yesbank', 'pingpay', 'superyes', 'tapicici', 'timecosmos', 'abfspay', 'slice', 'fam',
];

const MESSAGING_DOMAINS = [
  'wa.me',
  'api.whatsapp.com',
  'chat.whatsapp.com',
  'whatsapp.com',
  't.me',
  'telegram.me',
  'telegram.org',
  'linktr.ee',
  'bit.ly',
  'tinyurl.com',
  'beacons.ai',
  'bio.link',
  'linkin.bio',
  'instagram.com',
  'instagr.am',
  'ig.me',
  'm.me',
  'facebook.com',
  'fb.me',
  'fb.com',
  'snapchat.com',
  'youtube.com',
  'youtu.be',
  'x.com',
  'twitter.com',
  'threads.net',
  'linkedin.com',
  'signal.me',
  'calendly.com',
];

const GENERIC_TLDS = [
  'com', 'in', 'co', 'co.in', 'net', 'org', 'io', 'me', 'ly', 'ee', 'link', 'bio', 'page', 'site', 'xyz', 'app', 'store',
  'shop', 'online', 'info', 'ai', 'gg', 'tv', 'to', 'cc', 'biz',
];

const KEYWORDS = [
  'whatsapp', 'whats app', 'watsapp', 'whatsap', 'watsap', 'wtsp', 'wapp', 'telegram', 'signal app',
  'dm me', 'direct message me', 'call me', 'text me', 'ping me', 'message me', 'reach me', 'contact me',
  'my number', 'my no', 'my mobile', 'my email', 'my mail', 'my insta', 'insta id', 'ig id', 'snap id',
  'outside the app', 'outside platform', 'outside the platform', 'off platform', 'off-platform', 'directly pay',
  'pay directly', 'pay me directly', 'direct deal', 'gpay', 'google pay', 'phonepe', 'phone pe', 'paytm number',
  'upi id', 'bank details',
  'mujhe call karo', 'call karo', 'call kar', 'number bhejo', 'number do', 'number de', 'mera number', 'whatsapp karo',
  'message karo', 'msg karo', 'baat karte', 'seedha contact', 'direct contact', 'bahar baat',
  'मेरा नंबर', 'नंबर भेजो', 'कॉल करो', 'व्हाट्सएप', 'संपर्क करें',
];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const SPACED_AT_RE = new RegExp(
  `(?<=[\\p{L}\\p{N}._-])(?:\\s*@\\s+|@|\\s+@(?=(?:${EMAIL_PROVIDERS.map(escapeRe).join('|')})(?![\\p{L}\\p{N}])))(?=[\\p{L}\\p{N}])`,
  'gu',
);

function normalizeMapped(text: string): MappedText {
  let mt = MappedText.from(text)
    .mapChars((c) => (ZERO_WIDTH.test(c) ? '' : c))
    .mapChars((c) => c.normalize('NFKC'))
    .mapChars((c) => c.toLowerCase())
    .mapChars((c) => DEVANAGARI_DIGITS[c] ?? HOMOGLYPHS[c] ?? c);

  mt = mt.replace(NUMBER_RUN_RE, (m) => {
    const tokens = m[0].match(NUMBER_TOKEN_RE) ?? [];
    let out = '';
    let mult = 1;
    for (const tok of tokens) {
      const t = tok.toLowerCase();
      if (MULTIPLIERS[t] !== undefined) {
        mult = MULTIPLIERS[t]!;
        continue;
      }
      const d = /^\d$/.test(t) ? t : NUMBER_WORDS[t];
      if (d === undefined) continue;
      out += d.repeat(mult);
      mult = 1;
    }
    return out.length >= 4 ? out : m[0];
  });

  mt = mt.replace(/\s*(?:\(\s*at\s*\)|\[\s*at\s*\]|\{\s*at\s*\}|<\s*at\s*>|\(@\)|\[@\])\s*/giu, () => '@');
  mt = mt.replace(/\s*(?:\(\s*dot\s*\)|\[\s*dot\s*\]|\{\s*dot\s*\}|<\s*dot\s*>|\[\.\]|\(\.\))\s*/giu, () => '.');
  mt = mt.replace(
    /(?<=[\p{L}\p{N}._-])\s+(?:at|एट)\s+(?=[\p{L}\p{N}-]+\s*(?:\.|\s+dot\s+|\s+डॉट\s+))/giu,
    () => '@',
  );
  mt = mt.replace(/(?<=[\p{L}\p{N}])\s+(?:dot|डॉट)\s+(?=[\p{L}\p{N}])/giu, () => '.');
  mt = mt.replace(SPACED_AT_RE, () => '@');
  mt = mt.replace(/(?<=@[\p{L}\p{N}-]+)\s*\.\s*(?=[a-z]{2,})/gu, () => '.');
  return mt;
}

export function normalizeForContactScan(text: string): string {
  return normalizeMapped(text).toString();
}

interface RawHit {
  type: ContactFindingType;
  value: string;
  ns: number;
  ne: number;
  score: number;
}

const PHONE_RE = /(?<![\d])(?:(?:\+|00)?\s*91[\s\-.()]*|0)?[6-9](?:[\s\-.()]*\d){9}(?![\d])/g;
const DIGIT_RUN_RE = /(?<![\d])\d(?:[\s\-.()/]*\d){7,}(?![\d])/g;
const EMAIL_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
const UPI_RE = new RegExp(`[a-z0-9._-]{2,}@(?:${UPI_HANDLES.map(escapeRe).join('|')})(?![a-z0-9.])`, 'g');
const OBF_EMAIL_RE = new RegExp(
  `(?<![\\p{L}\\p{N}@])[\\p{L}\\p{N}._-]{3,}\\s*(?:@|\\s)\\s*(?:${EMAIL_PROVIDERS.map(escapeRe).join('|')})(?:\\s*(?:\\.|\\s)\\s*(?:com|in|co\\.in|co))?(?![\\p{L}\\p{N}])`,
  'gu',
);
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/g;
const MESSAGING_RE = new RegExp(
  `(?<![\\p{L}\\p{N}.-])(?:${MESSAGING_DOMAINS.map(escapeRe).join('|')})(?:\\/[^\\s<>"'\`]*)?`,
  'gu',
);
const DOMAIN_RE = new RegExp(
  `(?<![\\p{L}\\p{N}@.-])[a-z0-9][a-z0-9-]{1,62}\\.(?:${GENERIC_TLDS.map(escapeRe).join('|')})(?![\\p{L}\\p{N}-])(?:\\/[^\\s<>"'\`]*)?`,
  'gu',
);
const HANDLE_RE = /(?<![\p{L}\p{N}._@])@[a-z0-9._]{3,30}(?![\p{L}\p{N}_])/gu;
const KEYWORD_RE = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${KEYWORDS.sort((a, b) => b.length - a.length)
    .map((k) => escapeRe(k).replace(/\\? /g, '\\s*'))
    .join('|')})(?![\\p{L}\\p{N}])`,
  'giu',
);

function collect(re: RegExp, str: string, type: ContactFindingType, score: number, out: RawHit[], map?: (v: string) => string) {
  re.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(str)) !== null) {
    if (m[0].length === 0) {
      re.lastIndex++;
      continue;
    }
    out.push({ type, value: map ? map(m[0]) : m[0], ns: m.index, ne: m.index + m[0].length, score });
  }
}

function overlaps(a: { ns: number; ne: number }, b: { ns: number; ne: number }): boolean {
  return a.ns < b.ne && b.ns < a.ne;
}

function domainOf(url: string): string {
  return url
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0]!
    .toLowerCase();
}

export function scanContact(text: string | null | undefined, options: ContactScanOptions = {}): ContactScanResult {
  const maskToken = options.maskToken ?? DEFAULT_MASK_TOKEN;
  if (!text || !text.trim()) {
    return { findings: [], score: 0, hasContact: false, action: 'allow', masked: text ?? '', normalized: '' };
  }
  const allowHandles = new Set((options.allowHandles ?? []).map((h) => h.replace(/^@/, '').toLowerCase()));
  const allowDomains = (options.allowDomains ?? []).map((d) => d.toLowerCase().replace(/^www\./, ''));
  const detectHandles = options.detectHandles ?? true;
  const detectGenericUrls = options.detectGenericUrls ?? true;

  const mt = normalizeMapped(text);
  const norm = mt.toString();
  const hits: RawHit[] = [];

  collect(UPI_RE, norm, 'upi', 90, hits);
  collect(EMAIL_RE, norm, 'email', 90, hits);
  collect(PHONE_RE, norm, 'phone', 95, hits, (v) => v.replace(/\D/g, '').slice(-10));
  collect(MESSAGING_RE, norm, 'messaging_link', 85, hits);
  collect(URL_RE, norm, 'url', 60, hits);
  collect(OBF_EMAIL_RE, norm, 'email_obfuscated', 65, hits);
  collect(DIGIT_RUN_RE, norm, 'digits', 60, hits, (v) => v.replace(/\D/g, ''));
  if (detectGenericUrls) collect(DOMAIN_RE, norm, 'url', 50, hits);
  if (detectHandles) collect(HANDLE_RE, norm, 'handle', 40, hits);
  collect(KEYWORD_RE, norm, 'keyword', 25, hits);

  const accepted: RawHit[] = [];
  for (const h of hits) {
    if (h.type !== 'keyword' && accepted.some((a) => a.type !== 'keyword' && overlaps(a, h))) continue;
    if (h.type === 'keyword' && accepted.some((a) => a.type === 'keyword' && overlaps(a, h))) continue;
    if (h.type === 'handle' && allowHandles.has(h.value.slice(1))) continue;
    if ((h.type === 'url' || h.type === 'messaging_link') && allowDomains.length) {
      const d = domainOf(h.value);
      if (allowDomains.some((ad) => d === ad || d.endsWith(`.${ad}`))) continue;
    }
    if (h.type === 'email' && UPI_HANDLES.some((u) => h.value.endsWith(`@${u}`))) continue;
    accepted.push(h);
  }

  const findings: ContactFinding[] = accepted
    .map((h) => {
      const { s, e } = mt.sourceSpan(h.ns, h.ne);
      const original = text.slice(s, e);
      const obfuscated = h.type !== 'keyword' && !original.toLowerCase().includes(h.value.toLowerCase());
      return { type: h.type, value: h.value, start: s, end: e, score: obfuscated ? Math.min(100, h.score + 5) : h.score, obfuscated };
    })
    .sort((a, b) => a.start - b.start);

  const contactFindings = findings.filter((f) => f.type !== 'keyword');
  const hasContact = contactFindings.length > 0;
  const max = findings.reduce((m, f) => Math.max(m, f.score), 0);
  const bonus = Math.min(20, (findings.length - 1) * 5) + (findings.some((f) => f.obfuscated) ? 10 : 0);
  const score = findings.length ? Math.min(100, max + Math.max(0, bonus)) : 0;

  let action: ContactAction = 'allow';
  if (hasContact) {
    const strong = contactFindings.filter((f) => f.score >= 85).length;
    action = strong >= 2 || contactFindings.some((f) => f.obfuscated) || score >= 100 ? 'review' : 'mask';
  }

  const spans = contactFindings.map((f) => [f.start, f.end] as [number, number]).sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (last && sp[0] <= last[1]) last[1] = Math.max(last[1], sp[1]);
    else merged.push([...sp]);
  }
  let masked = '';
  let cursor = 0;
  for (const [s, e] of merged) {
    masked += text.slice(cursor, s) + maskToken;
    cursor = e;
  }
  masked += text.slice(cursor);

  return { findings, score, hasContact, action, masked, normalized: norm };
}

export function containsContact(text: string | null | undefined, options?: ContactScanOptions): boolean {
  return scanContact(text, options).hasContact;
}

export function maskContact(text: string, options?: ContactScanOptions): string {
  return scanContact(text, options).masked;
}
