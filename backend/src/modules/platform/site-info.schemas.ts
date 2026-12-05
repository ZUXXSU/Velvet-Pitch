import { z } from 'zod';

const url = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v.startsWith('/') || /^https?:\/\/[^\s]+$/i.test(v), 'Must be an http(s) URL or a path starting with /')
  .nullable();
const text = (max: number) => z.string().trim().max(max).nullable();

export const siteInfoSchema = z.object({
  about: z.object({ name: z.string().trim().min(1).max(80), tagline: z.string().trim().max(160), description: z.string().trim().max(2000) }).partial(),
  apps: z.object({ iosUrl: url, androidUrl: url, webUrl: url }).partial(),
  legal: z.object({ privacyUrl: url, termsUrl: url, licenseUrl: url, agreementUrl: url, refundUrl: url, cookiesUrl: url }).partial(),
  socials: z
    .object({ facebook: url, instagram: url, linkedin: url, x: url, youtube: url, threads: url, whatsapp: url, telegram: url, discord: url, github: url })
    .partial(),
  contact: z.object({ email: z.email().max(200).nullable(), phone: text(40), address: text(500), supportUrl: url }).partial(),
  maker: z.object({ name: text(120), role: text(120), portfolioUrl: url, note: text(500) }).partial(),
});

export const siteInfoUpdateSchema = siteInfoSchema.partial().strict();
export type SiteInfoUpdate = z.infer<typeof siteInfoUpdateSchema>;

export const SITE_INFO_DEFAULTS = {
  about: {
    name: 'Velvet Pitch',
    tagline: 'Where creators and brands make campaigns happen.',
    description:
      'Velvet Pitch is a creator–brand influencer marketplace. Brands launch campaigns and review applications; creators discover paid collaborations, pitch with gems and credits, and grow with subscriptions and analytics. Secure payouts and built-in trust & safety keep every collaboration fair.',
  },
  apps: { iosUrl: null, androidUrl: null, webUrl: null },
  legal: { privacyUrl: '/legal/privacy', termsUrl: '/legal/terms', licenseUrl: null, agreementUrl: null, refundUrl: null, cookiesUrl: null },
  socials: { facebook: null, instagram: null, linkedin: null, x: null, youtube: null, threads: null, whatsapp: null, telegram: null, discord: null, github: null },
  contact: { email: null, phone: null, address: null, supportUrl: null },
  maker: { name: null, role: null, portfolioUrl: null, note: null },
} as {
  about: { name: string; tagline: string; description: string };
  apps: Record<'iosUrl' | 'androidUrl' | 'webUrl', string | null>;
  legal: Record<'privacyUrl' | 'termsUrl' | 'licenseUrl' | 'agreementUrl' | 'refundUrl' | 'cookiesUrl', string | null>;
  socials: Record<'facebook' | 'instagram' | 'linkedin' | 'x' | 'youtube' | 'threads' | 'whatsapp' | 'telegram' | 'discord' | 'github', string | null>;
  contact: Record<'email' | 'phone' | 'address' | 'supportUrl', string | null>;
  maker: Record<'name' | 'role' | 'portfolioUrl' | 'note', string | null>;
};
export type SiteInfo = typeof SITE_INFO_DEFAULTS;
