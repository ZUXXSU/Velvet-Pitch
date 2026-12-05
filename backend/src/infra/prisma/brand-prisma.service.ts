import { Injectable } from '@nestjs/common';
import { ConfigService } from '../../config/config.service.js';
import { AppError } from '../../common/errors.js';
import { createBasePrismaClient } from './prisma.service.js';

export const BRAND_BLOCKED_MODELS: ReadonlySet<string> = new Set([
  'CreatorContact',
  'OauthToken',
  'PayoutAccount',
  'KycDocument',
  'AuthSession',
  'RefreshToken',
  'OtpChallenge',
  'PasswordReset',
  'WebauthnCredential',
  'ModerationItem',
  'UserViolation',
  'AuditLog',
  'IdempotencyKey',
  'StaffProfile',
  'AdminNote',
  'ConsentRecord',
  'DsrRequest',
  'GuardianConsent',
  'ErasureNotice',
  'SecurityIncident',
  'IntegrationSetting',
  'ProviderHealth',
  'WebhookEvent',
  'UserRole',
]);

export const BRAND_BLOCKED_RELATIONS: ReadonlySet<string> = new Set([
  'contact',
  'token',
  'payoutAccounts',
  'payoutAccount',
  'kycDocuments',
  'sessions',
  'refreshTokens',
  'otpChallenges',
  'passwordResets',
  'webauthnCredentials',
  'violations',
  'consentRecords',
  'dsrRequests',
  'guardianConsents',
  'erasureNotices',
  'staffProfile',
  'userRoles',
  'deviceTokens',
]);

const OMIT = {
  user: {
    email: true,
    phone: true,
    emailHash: true,
    phoneHash: true,
    passwordHash: true,
    passwordChangedAt: true,
    googleSub: true,
    mfaTotpSecretEnc: true,
    dateOfBirth: true,
    failedLoginCount: true,
    lockedUntil: true,
  },
  creator: {
    flags: true,
    strikes: true,
    isMinor: true,
  },
  payout: {
    utr: true,
    providerPayoutId: true,
    idempotencyKey: true,
  },
} as const;

function assertSafeArgs(model: string, value: unknown, path: string[] = []): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const v of value) assertSafeArgs(model, v, path);
    return;
  }
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const inProjection = path.length > 0 && (path[path.length - 1] === 'include' || path[path.length - 1] === 'select');
    if (inProjection && BRAND_BLOCKED_RELATIONS.has(key) && v) {
      throw new AppError('FORBIDDEN', `Relation "${key}" is not accessible from brand context`, 403, { model });
    }
    if (inProjection && key === '_count') continue;
    assertSafeArgs(model, v, [...path, key]);
  }
}

function buildBrandClient(config: ConfigService) {
  const base = createBasePrismaClient(config, { omit: OMIT });
  return base.$extends({
    name: 'velvet-brand-guard',
    query: {
      $allModels: {
        async $allOperations({ model, args, query }) {
          if (BRAND_BLOCKED_MODELS.has(model)) {
            throw new AppError('FORBIDDEN', `Model "${model}" is not accessible from brand context`, 403);
          }
          assertSafeArgs(model, args);
          return query(args);
        },
      },
    },
    client: {
      async onModuleDestroy() {
        await base.$disconnect();
      },
    },
  });
}

export type BrandPrismaClient = ReturnType<typeof buildBrandClient>;

export interface BrandPrismaService extends BrandPrismaClient {}

@Injectable()
export class BrandPrismaService {
  constructor(config: ConfigService) {
    return buildBrandClient(config) as unknown as BrandPrismaService;
  }
}
