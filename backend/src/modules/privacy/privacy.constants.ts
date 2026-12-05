export const RETENTION_QUEUE = 'retention' as const;

export const PRIVACY_JOBS = {
  sweep: 'retention-sweep',
  consentWithdrawn: 'consent-withdrawn',
  accessExport: 'dsr-access-export',
  incidentNotify: 'incident-notify',
} as const;

export const DSR_DUE_DAYS = 90;
export const DSR_SLA_DAYS = 30;
export const ERASURE_NOTICE_HOURS = 48;
export const FINANCE_RETENTION_YEARS = 8;
export const LOG_RETENTION_MIN_DAYS = 365;
export const DSR_EXPORT_URL_TTL_SEC = 72 * 3600;
export const CERT_IN_DEADLINE_HOURS = 6;
export const BOARD_DEADLINE_HOURS = 72;
export const ADULT_AGE = 18;

export const REQUIRED_PURPOSES = new Set(['account', 'kyc_payouts']);
