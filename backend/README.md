# @velvet/backend

NestJS 12 (Fastify) API + BullMQ worker for Velvet Pitch. Prisma 7 (multi-file schema), Postgres 17, Valkey 8. The API also serves the static brand web export at `/` and the admin export at `/admin/` (CONTRACT §7).

## Run locally

```bash
docker compose up -d                       # postgres + valkey (repo root)
pnpm plugin:up                             # optional: third-party emulators (plugin/), sets endpoint overrides
cp .env.example .env                       # repo root; fill BLIND_INDEX_KEY, JWT_PRIVATE_KEY, KMS_KEY_ID ...
pnpm --filter @velvet/backend db:generate
pnpm --filter @velvet/backend db:migrate:dev --name init   # first time only (creates prisma/migrations)
pnpm db:seed
pnpm --filter @velvet/backend dev           # API on :8090 locally (`PORT` in `.env`; schema default 8080), docs at /docs
pnpm --filter @velvet/backend dev:worker    # BullMQ worker
```

`db:migrate` / `db:migrate:dev` also apply `prisma/sql/core_guards.sql` (append-only triggers for `audit_log` + `credit_ledger`, pg_trgm indexes) and `prisma/sql/intel_views.sql`.

Dev uses `@swc-node/register` (decorator metadata is required by Nest DI; `tsx`/esbuild cannot emit it). The seed runs with `tsx` (no DI).

## Layout

| Path | What |
|---|---|
| `src/main.ts` | `createApp()` (Fastify, helmet, cookies, CORS, URI versioning `/v1`, raw body for `/v1/webhooks/*`, OpenAPI) + listen. `--emit-openapi` writes `openapi/openapi.json` and exits. |
| `src/worker.ts` | Starts a BullMQ `Worker` for every queue that has registered handlers; upserts registered schedulers. `JOB_NAME=<schedulerId>` runs one scheduled job once and exits 0/1 (cloud cron jobs). |
| `src/instrumentation.ts` | OTel (OTLP when `OTEL_EXPORTER_OTLP_ENDPOINT` set; Azure Monitor when `APPLICATIONINSIGHTS_CONNECTION_STRING` set) + Sentry (`SENTRY_DSN`). Loaded with `--import`. |
| `src/config` | zod env schema + `ConfigService` (`config.get('KEY')`, helpers like `awsEndpoint()`, `cashfreePgBase`, `kmsKeyId`). `__SET_ME__` counts as unset; `APP_ENV=prod` refuses sentinels, http/private base URLs and `NODE_EXTRA_CA_CERTS`. |
| `src/infra` | prisma, crypto, redis, cache, queue, rate-limit, push, otp, cloud (storage/kms/mail adapters per `CLOUD_PROVIDER` / `EMAIL_PROVIDER`). |
| `src/common` | guards, decorators, CASL ability factory, interceptors, exception filter, pagination, zod pipes, idempotency, PII access logger, web-cookie helpers. |
| `src/modules/core` | auth, me, lookups, uploads, jobs, notifications, audit, health. `CoreModule` is `@Global`. |
| `src/modules/{marketplace,money,intel,admin,privacy}` | Domain groups (owned by their agents). |
| `src/web` | Static web serving + CSP. |
| `prisma/schema/*.prisma` | Multi-file schema (`base.prisma` owns generator, datasource, identity, RBAC, audit, jobs, uploads, lookups). |
| `test/e2e` | Testcontainers harness, contact-leak canary suite, BOLA/BFLA suite (`pnpm test:e2e`). |

## Conventions for module authors

### Routes, auth and permissions
- Controllers use paths without the version: `@Controller('brand/campaigns')` is served at `/v1/brand/campaigns`.
- `JwtAuthGuard` is global: every route requires auth unless `@Public()`. It accepts `Authorization: Bearer` or the `__Host-velvet_at` cookie; cookie-authenticated mutations need `X-CSRF: 1` and a same-origin `Origin`.
- Global guards (all no-ops without metadata): `KindsGuard` (`@Kinds('creator')`), `PermissionsGuard` (`@RequirePermissions('campaign.update')`, `@RequireAnyPermission(...)`), `StepUpGuard` (`@RequireStepUp()` = MFA re-verified within 5 min), `BrandScopeGuard` (every `/v1/brand/*` route: user must be an active member of `user.brandId`; role changes force re-login). Adding `@UseGuards(...)` on top is harmless.
- `@CurrentUser()` gives `AuthUser { userId, kind, sessionId, creatorId?, brandId?, brandRole?, adminRoles, permissions }`. Always scope queries with `user.brandId` / `user.creatorId` from the token, never from the request body.
- `AbilityFactory.forUser(user)` returns a CASL ability built from `role_permissions` (brand rules interpolate `${user.brandId}`); `abilityFactory.accessibleWhere(ability, 'read', 'Campaign')` gives a Prisma `where`. Call `abilityFactory.invalidate()` after editing roles.

### Validation and responses
- Bodies and queries: `@Body(ZodBody(schema))`, `@Query(ZodQuery(schema))`, `@Param('id', UuidParam())`. Schemas live in `@velvet/shared`.
- Errors: `throw new AppError('CODE', 'message', status, details?)` produces `{ error: { code, message, details } }`. Prisma P2002 becomes 409, P2025 becomes 404.
- `@Serialize(schema)` parses the response with that zod schema, which strips unknown keys. Every response is made JSON-safe: `bigint` becomes a number, `Date` becomes an ISO string. Brand responses outside `/v1/brand/{team,invites,profile,settings,billing}` have contact-like keys stripped and the event logged. This is a safety net, not a substitute for whitelist DTOs.
- Lists use `parsePage(query)` and `toPage(items, total, page, pageSize)`.
- `@Idempotent('scope')` honours the `Idempotency-Key` header and replays the stored response.
- `@Audit('campaign.publish', 'campaign')` writes an audit row after success. Every mutating `/v1/admin/*` request is audited automatically. You can also call `AuditService.record({...})` directly for explicit before/after diffs.

### Data access
- `PrismaService` is the full client. It also exposes encryption helpers:
  - `prisma.creatorContact.upsertPlain(creatorId, {email, phone?, whatsapp?})` and `.findPlain(creatorId)`
  - `prisma.oauthToken.upsertPlain` and `.findPlain`
  - `prisma.payoutAccount.encryptAccountNumber` and `.revealAccountNumber`
  - `prisma.kycDocument.encryptNumber` and `.revealNumber`
- Inside a transaction, the `tx` client has no extension methods. Encrypt first with `CryptoService`, then write the columns.
- `BrandPrismaService` is the brand-safe client. Use it for every query that serves a brand route. It omits user contact and secret columns, and it throws on PII models (`CreatorContact`, `KycDocument`, `PayoutAccount`, `OauthToken`, sessions, audit and others). It also throws when an `include`/`select` names a PII relation (`contact`, `token`, `payoutAccounts`, `kycDocuments`, ...).
- Admin contact reveal goes through `PiiAccessLogger.revealCreatorContact(user, creatorId, reasonCode)`, which checks the permission and writes an audit row. Pair the route with `@RequireStepUp()`.
- `CryptoService`: `encrypt` / `decrypt` (AES-256-GCM envelope; the DEK is wrapped by cloud KMS), `blindIndex` / `blindIndexEmail` / `blindIndexPhone`, `sha256`, `randomToken`.
- `credit_ledger` and `audit_log` are append-only (enforced by triggers). Erasure jobs can purge rows only inside a transaction that first runs `SET LOCAL velvet.allow_purge = 'on'`.

### Uploads
- The client calls `POST /v1/uploads/presign {purpose, contentType, sizeBytes}`, `PUT`s the file, then sends you the `key`.
- Call `UploadsService.consume(user.userId, key, 'campaign_cover', {type: 'campaign', id})`. It checks ownership, purpose, existence, size and type, and returns `{bucket, key, url}`. `url` is the public CDN URL for public purposes.
- `kyc_document` and `content_proof` go to the private bucket. Serve them with `StorageService.presignGet({bucket: 'private', key, ttlSec: 300})`.

### Queues and jobs
- Queue names (`src/infra/queue/queues.ts`): `metrics, pdf, export, notify, payouts, trust, hashtags, retention, reconcile, email, credits`. The Redis prefix is `QUEUE_PREFIX` (`{velvet}`, a cluster hash tag).
- Register processors in `onModuleInit` of any provider:
  ```ts
  constructor(private readonly registry: JobRegistry) {}
  onModuleInit() {
    this.registry.register('pdf', 'invoice', async (data, job) => ({ resultKey }));
    this.registry.registerScheduler({ queue: 'payouts', id: 'payout-cycle', name: 'payout-cycle', pattern: '0 6 * * *' });
  }
  ```
  Schedulers default to `tz: 'Asia/Kolkata'`. A scheduler `id` is also its `JOB_NAME` for one-shot cron runs.
- Enqueue with `QueueService.enqueue(queue, name, data, opts?)`. Keep PII out of job payloads; pass ids.
- Trackable jobs (polled by `GET /v1/jobs/:id`):
  1. Create the job: `const { jobId } = await jobs.create('pdf.invoice', userId, payload)`.
  2. Enqueue it with `jobId` inside `data`.
  3. In the handler, call `jobs.complete(jobId, resultKey, { fileName })`, or return `{ resultKey }`. The worker marks the job running, completes it from a returned `resultKey`, and calls `jobs.fail()` after the final attempt fails.
  4. Write the result to the private bucket. The API signs the download URL.

### Notifications
`NotificationService.notify(userId, { type, title, body, deepLink?, data?, channels?: ['push','email'] })` writes the in-app row and enqueues delivery. Push uses FCM HTTP v1 and deletes `UNREGISTERED` tokens. Email resolves the address server-side; for creators it is decrypted from `creator_contact`. For arbitrary templated mail, enqueue `email:send {to, template, data}` (templates live in `src/infra/cloud/mail/templates.ts`).

### Auth flows
- Creators: OTP over WhatsApp/SMS. Brands: OTP for signup, then email + password.
- Admins: password, then mandatory MFA:
  - Before MFA, login returns `{mfaRequired, mfaToken, methods}`.
  - Staff with no factor yet enrol through `POST auth/mfa/totp/enroll` and `.../enroll/verify`.
  - Passkeys register through `auth/webauthn/register/*`.
  - Step-up uses `POST auth/step-up/options` and `POST auth/step-up/verify`.
- Refresh tokens are opaque and rotate on every use. Reusing an old token revokes the whole session.
- Web clients send `X-Client: web` and get `__Host-velvet_at` / `__Host-velvet_rt` cookies, with no tokens in the body.
- Invited users without a password: issue `PasswordService.issueSetPasswordToken(userId)` and let the client call `POST /v1/auth/password/set {token, password}`. That call signs them in.

## Tests
`pnpm test` runs the unit tests. `pnpm test:e2e` runs the e2e suites. The harness starts Postgres 17 and Valkey 8 with Testcontainers, or uses `TEST_DATABASE_URL` / `TEST_REDIS_URL`. KMS calls need a reachable KMS: real credentials, or the plugin emulator via `AWS_ENDPOINT_URL`.
