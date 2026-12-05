import en from '../messages/en.json';
import hi from '../messages/hi.json';

export const locales = ['en', 'hi'] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = 'en';
export const localeLabels: Record<Locale, string> = { en: 'English', hi: 'हिन्दी' };

export type Messages = typeof en;

const STORAGE_KEY = 'velvet.locale';
const COOKIE_KEY = 'velvet_locale';

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (locales as readonly string[]).includes(v);
}

type Dict = { [k: string]: string | Dict };

function deepMerge(base: Dict, over: Dict): Dict {
  const out: Dict = { ...base };
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = typeof v === 'object' && v !== null && typeof b === 'object' && b !== null ? deepMerge(b, v) : v;
  }
  return out;
}

const catalog: Record<Locale, Messages> = {
  en,
  hi: deepMerge(en as unknown as Dict, hi as unknown as Dict) as unknown as Messages,
};

export function getMessages(locale: Locale): Messages {
  return catalog[locale];
}

export function readStoredLocale(): Locale {
  if (typeof window === 'undefined') return defaultLocale;
  try {
    const ls = window.localStorage.getItem(STORAGE_KEY);
    if (isLocale(ls)) return ls;
  } catch {
  }
  const m = new RegExp(`(?:^|; )${COOKIE_KEY}=([^;]+)`).exec(document.cookie);
  if (m && isLocale(m[1])) return m[1];
  const nav = window.navigator.language?.slice(0, 2);
  return isLocale(nav) ? nav : defaultLocale;
}

export function storeLocale(locale: Locale): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
  }
  document.cookie = `${COOKIE_KEY}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`;
  document.documentElement.lang = locale;
}

