> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — backend-core

These are the providers, conventions and deviations that the other backend agents and the stitch pass need. Paths are relative to `backend/`. `backend/README.md` explains how to use each one.

## Global providers (CoreModule is `@Global`, so inject by class)
| Token (class) | File | Notes |
|---|---|---|
| `ConfigService` | `src/config/config.service.ts` | Has `get(key)`, `allowedOrigins`, `awsEndpoint(svc)`, `gcpEndpoint(svc)`, `kmsKeyId`, `kmsKycKeyId`, `cashfreePgBase`, `cashfreePayoutBase`, `cashfreeVerificationBase`, `azureCredentialOptions` and `*Configured` flags. `ConfigService.fromEnv()` works outside DI. |
| `PrismaService` | `src/infra/prisma/prisma.service.ts` | Full client plus encryption model methods:<br>• `creatorContact.upsertPlain` / `findPlain` / `findCreatorIdByEmail` / `findCreatorIdByPhone`<br>• `oauthToken.upsertPlain` / `findPlain`<br>• `payoutAccount.encryptAccountNumber` / `revealAccountNumber`<br>• `kycDocument.encryptNumber` / `revealNumber`<br>Type helpers: `PrismaTx`, `PrismaServiceClient`. |
| `BrandPrismaService` | `src/infra/prisma/brand-prisma.service.ts` | Global `omit` hides contact and secret columns. Throws 403 `FORBIDDEN` on PII models and PII relations (`BRAND_BLOCKED_MODELS` / `BRAND_BLOCKED_RELATIONS`). |
| `CryptoService` | `src/infra/crypto/crypto.service.ts` | `encrypt`, `decrypt`, `encryptJson` / `decryptJson`, `blindIndex`, `blindIndexEmail`, `blindIndexPhone`, `hashOtp`, `sha256`, `randomToken`, `randomDigits`, `safeEqual`. |
| `StorageService` (abstract) | `src/infra/cloud/storage/storage.service.ts` | `presignPut`, `presignGet`, `putObject`, `getObject`, `deleteObject`, `headObject`, `publicUrl`. Adapters: `s3` (aws), `azure-blob`, `gcs`. |
| `KmsService` (abstract) | `src/infra/cloud/kms/kms.service.ts` | `generateDataKey`, `decryptDataKey`. Adapters: aws, azure-keyvault, gcp. `createKmsService(config)` is the factory for scripts. |
| `MailService` (abstract) | `src/infra/cloud/mail/mail.service.ts` | `send({to, template, data, subject?})`. Templates: `otp`, `password_reset`, `brand_invite`, `staff_invite`, `welcome_creator`, `welcome_brand`, `notification`, `job_ready`, `generic`. |
| `OtpProvider` (abstract) | `src/infra/otp/otp.provider.ts` | msg91, gupshup (WhatsApp + enterprise SMS) and email, behind a routing provider. |
| `PushService` | `src/infra/push/push.service.ts` | FCM HTTP v1 through a jose-signed service-account JWT. `sendToUser`, `sendToTokens`. Deletes `UNREGISTERED` tokens. |
| `RedisService` | `src/infra/redis/redis.service.ts` | Cluster-aware (`REDIS_CLUSTER`), `REDIS_TLS_CA`. `key(...)`, `incrWithTtl`, `setNx`, `createBullConnection`. |
| `CacheService` | `src/infra/cache/cache.service.ts` | `get`, `set`, `del`, `wrap`, `bumpVersion`, `version`. BigInt-safe. |
| `QueueService` | `src/infra/queue/queue.service.ts` | `enqueue(queue, name, data, opts?)`, `enqueueBulk`, `upsertScheduler`, `getQueue`, `counts`. |
| `JobRegistry` | `src/infra/queue/job-registry.ts` | `register(queue, name, handler)`; the name `'*'` acts as a wildcard. `registerScheduler({queue, id, name, pattern \| every, tz?, data?})`. |
| `QueueName` | `src/infra/queue/queues.ts` | `metrics, pdf, export, notify, payouts, trust, hashtags, retention, reconcile, email, credits`. |
| `AbilityFactory` | `src/common/casl/ability.factory.ts` | `forUser(user)`, `resolve({userId, kind, brandRole})`, `accessibleWhere(ability, action, subject)`, `invalidate()`. |
| `AuditService` | `src/modules/core/audit/audit.service.ts` | `record({actorId?, actorType?, action, entityType, entityId?, orgId?, before?, after?, data?, reasonCode?, ip?, ...})`. Hash-chained under `pg_advisory_xact_lock`. Also `verifyChain(limit)`, static `computeHash`, and `canonicalJson`. Actor, IP and request id default from the request context. |
| `PiiAccessLogger` | `src/common/pii/pii-access.logger.ts` | `log(...)`, `revealCreatorContact(actor, creatorId, reasonCode, note?)`, `accessHistory(...)`. |
| `IdempotencyService` | `src/common/idempotency/idempotency.service.ts` | `run(...)`, `hashRequest(...)`. Uses the `idempotency_keys` table. |
| `NotificationService` | `src/modules/core/notifications/notification.service.ts` | `notify(userId, {type, title, body, deepLink?, data?, channels?})`, `notifyMany`, `list`, `markRead`, `markAllRead`, `unreadCount`. Email jobs: `EMAIL_JOBS.send` with `{to, template, data, subject?}`. |
| `JobsService` | `src/modules/core/jobs/jobs.service.ts` | `create(type, ownerUserId, payload, queue?) → {jobId}`, `markRunning`, `complete(jobId, resultKey, meta?)` (`meta.fileName` sets the download name), `fail`, `isFinished`, `get`. It does NOT enqueue: callers enqueue with `jobId` in `data`. |
| `UploadsService` | `src/modules/core/uploads/uploads.service.ts` | `presign`, `consume(userId, key, purpose \| purposes[], entity?)`, `purgeAbandoned`. |
| `LookupsService`, `MeService`, `TokenService`, `SessionService`, `MfaService`, `PasswordService` | `src/modules/core/...` | `PasswordService`:<br>• `hash`, `verify`<br>• `issueSetPasswordToken(userId) → {token, expiresAt}` (72 h)<br>• `consumeToken`, `setPassword`<br>`SessionService`: `issue`, `refresh`, `revoke`, `revokeAllForUser`, `markStepUp`. |
| Guards | `src/common/guards/*.guard.ts` | `JwtAuthGuard`, `KindsGuard`, `PermissionsGuard`, `StepUpGuard` and `BrandScopeGuard` are all registered globally as `APP_GUARD`. `VelvetThrottlerGuard` lives in `src/infra/rate-limit/rate-limit.ts`. |

## Decorators and helpers
- **Decorators** (`src/common/decorators/`):
  - `@Public`, `@CurrentUser(field?)`, `@OptionalUser`
  - `@RequirePermissions(...keys)`, `@RequireAnyPermission`, `@Kinds(...)`, `@RequireStepUp(maxAgeSec=300)`
  - `@Audit(action, entityType, idParam)`, `@Serialize(zodSchema)`, `@BrandScoped`
  - `@Idempotent(scope)`, `@RawBody`
- **Zod pipes** (`src/common/zod.ts`): `ZodBody`, `ZodQuery`, `ZodParam`, `UuidParam()`, `parseOrThrow`, `zodDto`.
- **Errors** (`src/common/errors.ts`): `AppError(code, message, status, details?)`, plus `AppError.notFound`, `.forbidden`, `.unauthenticated`, `.conflict` and `.badRequest`.
- **Pagination** (`src/common/pagination.ts`): `parsePage(query)`, `toPage(items, total, page, pageSize)`, `orderByFrom(sort, allowed, fallback)`.
- **Rate limits** (`src/infra/rate-limit/rate-limit.ts`): `AuthThrottle()`, `OtpThrottle()`, `ExportThrottle()`, `WebhookThrottle()`.
- **Masking** (`src/common/mask.ts`): `maskEmail`, `maskPhone`, `maskPan`, `last4`.

## Request pipeline
- **Interceptors**, outer to inner:
  1. RequestContext (AsyncLocalStorage)
  2. Idempotency
  3. Audit (auto-audits mutating `/v1/admin/*`)
  4. ResponseSerializer (bigint, Date, `@Serialize`, brand contact-key strip)
- **Exceptions**: a global filter maps errors to the CONTRACT error shape.
- **Raw body**: kept only for `/v1/webhooks/*`. `req.rawBody` is a Buffer; read it with `@RawBody()`. The raw-body routes are `RAW_BODY_ROUTES` in `@velvet/shared/api-routes`. Urlencoded bodies are parsed (Nest rawBody mode, or `@fastify/formbody` when absent).

## Auth endpoints added beyond CONTRACT §3 (all under /v1/auth)
- **MFA during login**:
  - `mfa/webauthn/options {mfaToken}` and `mfa/webauthn/verify {mfaToken, response}`
  - `mfa/totp/enroll {mfaToken}` and `mfa/totp/enroll/verify {mfaToken, code}`, used for first-time staff enrolment
- **Authenticated factor setup**:
  - `mfa/totp/setup` and `mfa/totp/enable {code}`
  - `webauthn/register/options` and `webauthn/register/verify {response, name?}`
- **Step-up**: `step-up/options` returns `{methods, webauthn}`. `step-up/verify` takes `{method:'totp', code}` or `{method:'webauthn', response}`.
- **Invite password**: `password/set {token, password}`. It consumes a token from `PasswordService.issueSetPasswordToken` and signs the user in. Marketplace's invite accept should return that token as `setPasswordToken` instead of `nextStep:'set_password'` → forgot.
- **Device removal**: `DELETE me/devices {token}`.
- **Health and keys**: `GET /health`, `/health/live` and `/health/ready` are unversioned. `GET /.well-known/jwks.json` serves the EdDSA public key.
- **Login responses**: `auth/login` and `auth/google` can return `{mfaRequired:true, mfaToken, methods, enrollmentRequired?}`. Admins always get this; so do users who have MFA enabled.
- **Google sign-in**: if no account matches, the response is 404 `ACCOUNT_NOT_FOUND` with `details.email`.
- **OTP login with an unknown identifier**: it returns a normal `OtpSent`, so accounts can't be enumerated, and verification then fails. Staff cannot use OTP login.

## Deviations / decisions
- **`__Host-velvet_rt` cookie path**: CONTRACT §7 asks for `/v1/auth`, but RFC 6265bis requires `__Host-` cookies to use `Path=/`; browsers reject any other path. The cookie is set with `Path=/`. It is HttpOnly, Secure and SameSite=Lax, and it is only read by `POST /v1/auth/refresh`, which requires `X-CSRF: 1` plus a same-origin Origin.
- **Creator contact storage**: no plaintext creator email or phone on `users`; only `emailHash` / `phoneHash`. Plaintext exists only encrypted, in `creator_contact`. `users.email` / `users.phone` plaintext is set only for brand members and staff.
- **Append-only tables**: `prisma/sql/core_guards.sql` applies the append-only triggers on `audit_log` and `credit_ledger`, plus the pg_trgm indexes. Erasure code must `SET LOCAL velvet.allow_purge = 'on'` inside its transaction before cascading deletes that touch the ledger. `db:migrate`, `db:migrate:dev` and `db:seed` run `core_guards.sql` and `intel_views.sql`.
- **No migrations committed yet**: no `prisma/migrations` folder exists, because running Prisma was out of scope. Before the first deploy, run `pnpm --filter @velvet/backend db:migrate:dev --name init` once.
- **Seed delegation**: `prisma/seed.ts` delegates privacy data to `seed/privacy.seed.ts` (`seedPrivacy`) and fee rules + integration settings to `seed/money.seed.ts` (`seedMoney`). Core seeds:
  - reference data
  - RBAC, including `integration.manage` for super_admin and finance
  - the super admin (`SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`)
  - portfolio templates
  - demo data from `velvet_pitch_app/assets/mock/*.json` (rupees ×100 → paise; skipped when `APP_ENV=prod` or `SEED_DEMO=false`)
- **Dev runner**: `@swc-node/register` replaces tsx, because tsx/esbuild cannot emit decorator metadata. `tsx` is used only by the seed.
- **Static web**: `src/web/static-web.ts` serves `build/web/brand` and `build/web/admin`.
  - Admin access can be restricted with `ADMIN_HOSTS` / `ADMIN_ALLOWED_CIDRS` (otherwise 404). An admin host's `/` redirects to `/admin/`.
  - HTML gets a per-file CSP that lists sha256 hashes of its inline scripts, computed at first serve. CSP falls back to `'unsafe-inline'` if a page has more than 300 inline scripts.
  - Allowed CSP origins: the Razorpay/Cashfree script and frame origins (including the configured URLs), `accounts.google.com`, and CDN + storage origins for `connect-src` / `img-src`.
  - Caching: `/_next/static/*` is immutable for 1 year; HTML is `no-cache`.
- **Build**: `tools/build-web.mjs` builds both Next apps (`pnpm --filter <app>... build`) and copies each `out/` to `backend/build/web/{brand,admin}`. Backend `build` depends on `//#build:web` (see `backend/turbo.json`).
- **Group Prisma files**: comment stripping (CONTRACT §12) was applied to `base.prisma` and every core-owned file. The group schema files (`marketplace|money|intel|admin|privacy.prisma`) are owned by their agents now and still contain `//` comments that I wrote originally; strip them during stitch.

## Env keys added beyond PLAN §6
| Area | Keys |
|---|---|
| Server, static web, jobs | `PORT`, `WEB_STATIC_DIR`, `ADMIN_HOSTS`, `ADMIN_ALLOWED_CIDRS`, `STAFF_EMAIL_DOMAINS`, `JOB_NAME` |
| Data and keys | `DIRECT_DATABASE_URL`, `REDIS_TLS_CA`, `KMS_KYC_KEY_ID`, `BLIND_INDEX_KEY` |
| Auth | `ACCESS_TOKEN_TTL_SEC`, `REFRESH_TOKEN_TTL_DAYS`, `ADMIN_SESSION_TTL_HOURS`, `GOOGLE_CLIENT_IDS`, `WEBAUTHN_RP_ID`, `WEBAUTHN_RP_NAME`, `WEBAUTHN_ORIGINS` |
| Messaging and mail | `EMAIL_API_KEY`, `OTP_SENDER_ID`, `OTP_WHATSAPP_TEMPLATE`, `OTP_SMS_TEMPLATE_ID`, `GUPSHUP_SMS_USER_ID`, `GUPSHUP_SMS_PASSWORD`, `SMTP_*` |
| Product | `MONTHLY_FREE_CREDITS` |
| Observability | `SWAGGER_ENABLED`, `SENTRY_DSN`, `APPLICATIONINSIGHTS_CONNECTION_STRING`, `NODE_EXTRA_CA_CERTS` (prod-guarded) |
| Cloud | `AZURE_DISABLE_INSTANCE_DISCOVERY`, `GCP_REGION`, `GCP_KMS_KEY_RING`, `GCP_TASKS_ENDPOINT` |
| Third-party base URLs | All §10/§13 keys, plus `CASHFREE_AUTOCOLLECT_BASE` |
| Intel | `INSTAGRAM_*`, `FACEBOOK_GRAPH_VERSION`, `YOUTUBE_DAILY_QUOTA`, `APP_SOCIAL_CALLBACK_DEEPLINK`, `SOCIAL_STATE_SECRET`, `INTEL_*` |
| Money | Every key in `docs/NOTES-money.md` |

- **Defaults**: buckets `velvet-media` / `velvet-kyc`. KMS keys: `alias/velvet-pii` / `alias/velvet-kyc` (aws), `velvet-kek` (azure), `projects/<p>/locations/<GCP_REGION>/keyRings/velvet/cryptoKeys/{pii-kek,kyc-kek}` (gcp).
- **Unset values**: `__SET_ME__` counts as unset; with `APP_ENV=prod` the app refuses to boot while any key still holds it.

## Open items for stitch
- Make sure the `money`, `marketplace` and `intel` module files use the same queue names as the schedulers above. The `credits` queue has been added.
- Marketplace invite accept should return `setPasswordToken` from `PasswordService.issueSetPasswordToken`.
- The admin audit page should verify the chain with `AuditService.verifyChain` / `computeHash`. The hash covers `canonicalJson` of these row fields: `ts`, `actorId`, `actorType`, `actorRole`, `sessionId`, `ip`, `userAgent`, `action`, `entityType`, `entityId`, `orgId`, `reasonCode`, `diff`, `requestId`.
