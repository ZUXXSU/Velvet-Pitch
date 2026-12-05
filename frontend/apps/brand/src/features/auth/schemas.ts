import { z } from 'zod';

export const passwordSchema = z
  .string()
  .min(10, 'Use at least 10 characters')
  .max(128, 'Use at most 128 characters')
  .regex(/[a-z]/, 'Add a lowercase letter')
  .regex(/[A-Z]/, 'Add an uppercase letter')
  .regex(/\d/, 'Add a number');

export const emailSchema = z.string().trim().min(1, 'Enter your email').email('Enter a valid email');

const personalDomains = ['gmail.com', 'googlemail.com', 'yahoo.com', 'yahoo.in', 'yahoo.co.in', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'icloud.com', 'rediffmail.com', 'proton.me', 'protonmail.com'];

export const workEmailSchema = emailSchema.refine(
  (v) => !personalDomains.includes(v.split('@')[1]?.toLowerCase() ?? ''),
  'Please use your company email (not Gmail, Yahoo, Hotmail or Outlook)',
);

export const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function passwordChecks(v: string) {
  return [
    { ok: v.length >= 10, label: '10+ characters' },
    { ok: /[A-Z]/.test(v), label: 'Uppercase' },
    { ok: /[a-z]/.test(v), label: 'Lowercase' },
    { ok: /\d/.test(v), label: 'Number' },
  ];
}
