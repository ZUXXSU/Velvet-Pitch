import { envInt, envJson, envStr, trimSlash } from '@velvet-plugin/shared';

function list(name: string): string[] {
  return (envStr(name) ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export const config = {
  mailpitUrl: trimSlash(envStr('MAILPIT_URL', 'http://mailpit:8025')),
  dlrTarget: envStr('MESSAGING_DLR_TARGET') ? trimSlash(envStr('MESSAGING_DLR_TARGET')!) : undefined,
  dlrTargets: {
    msg91: envStr('MESSAGING_DLR_TARGET_MSG91'),
    gupshup: envStr('MESSAGING_DLR_TARGET_GUPSHUP'),
    'gupshup-enterprise': envStr('MESSAGING_DLR_TARGET_GUPSHUP_SMS'),
    meta: envStr('MESSAGING_DLR_TARGET_META'),
    resend: envStr('MESSAGING_DLR_TARGET_RESEND'),
  } as Record<string, string | undefined>,
  metaAppSecret: envStr('META_APP_SECRET'),
  metaWabaId: envStr('META_WABA_ID', '100000000000001'),
  gupshupAppName: envStr('GUPSHUP_APP_NAME', 'VelvetPitch'),
  msg91Authkeys: list('MSG91_AUTHKEYS'),
  gupshupApiKeys: list('GUPSHUP_API_KEYS'),
  gupshupSmsUsers: list('GUPSHUP_SMS_USERS'),
  metaTokens: list('META_WA_TOKENS'),
  resendApiKeys: list('RESEND_API_KEYS'),
  dltTemplateIds: list('DLT_TEMPLATE_IDS'),
  msg91Templates: envJson<Record<string, string>>('MSG91_TEMPLATES', {}),
  gupshupTemplates: envJson<Record<string, string>>('GUPSHUP_TEMPLATES', {}),
  metaTemplates: envJson<Record<string, string>>('META_WA_TEMPLATES', {}),
  otpLength: envInt('OTP_DEFAULT_LENGTH', 6),
  otpExpiryMinutes: envInt('OTP_DEFAULT_EXPIRY_MINUTES', 5),
  deliveryDelayMs: envInt('DELIVERY_DELAY_MS', 400),
  readDelayMs: envInt('READ_DELAY_MS', 1500),
  retention: envInt('MESSAGING_RETENTION', 1000),
};

export const DEFAULT_OTP_TEXT = '##otp## is your Velvet Pitch verification code. It expires in ##minutes## minutes. Do not share it.';
export const DEFAULT_WA_AUTH_TEXT = '*{{1}}* is your verification code. For your security, do not share this code.';

export function allowed(list: string[], key: string | undefined, strict: boolean): boolean {
  if (!key) return false;
  if (!strict || list.length === 0) return true;
  return list.includes(key);
}

export function dlrUrl(provider: string): string | undefined {
  const specific = config.dlrTargets[provider];
  if (specific) return specific;
  if (!config.dlrTarget) return undefined;
  return `${config.dlrTarget}/${provider === 'gupshup-enterprise' ? 'gupshup-sms' : provider}`;
}
