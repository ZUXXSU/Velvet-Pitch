> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 01 — Backend Stack Recommendation (Velvet Pitch) — researched 2026-11-24

## Verdict: NestJS 12 + Prisma 7 + PostgreSQL + BullMQ/Valkey, TypeScript on Node 24 LTS, pnpm 11 + Turborepo 2.11 monorepo
The deciding reason is one language across backend, web (brand + admin), and shared types. The backend emits OpenAPI for Flutter codegen. Every infrastructure dependency is a commodity that all 3 clouds run as a managed service: Postgres, a Redis-protocol store, object storage, KMS, and containers.

## Versions (late 2026; pin exact versions with `npm view <pkg> version` at scaffold time)
| Concern | Package | Version |
|---|---|---|
| Runtime | Node.js | 24 LTS (Maintenance since Oct 2026, EOL 2028-04-30); move to Node 26 LTS around mid-2027 |
| Framework | @nestjs/core, common, platform-fastify, config, terminus, throttler, schedule | ^12.5 (12.0 GA Aug 2026, ESM-first, Node >=22.12) |
| Language | typescript | ^6 (the version Nest 12 `nest upgrade` installs) |
| ORM / migrations | prisma, @prisma/client, @prisma/adapter-pg, pg | ^7 (Rust-free client, `prisma-client` generator) |
| OpenAPI | @nestjs/swagger | ^12 (ESM-only; nullable spelling changed) |
| Validation | zod ^4 + nestjs-zod ^5 (uses built-in z.toJSONSchema) | Nest 12 decorators accept Standard Schema |
| Queue | bullmq | ^6 (6.x since Jul 2026; or pin 5.x LTS if 6.x feels too new) |
| Queue UI | @bull-board/api, @bull-board/nestjs | latest |
| Redis client | ioredis ^5 (BullMQ default) | |
| PDF | playwright-core | 1.65 (Nov 2026; Chromium installed in the worker image only) |
| Excel | exceljs | 4.4.0 (stale since 2023; pin it, write-only, streaming WorkbookWriter) |
| Payments | razorpay | 2.9.6 (Payments). RazorpayX Payouts through a thin typed REST client |
| Push / email | firebase-admin ^13, @aws-sdk/client-sesv2 or nodemailer ^7 behind a MailPort | |
| Logging | pino ^10, nestjs-pino, pino-http | |
| Telemetry | @opentelemetry/sdk-node + auto-instrumentations (JS SDK 3.x, 2026) and an OTLP exporter | vendor-neutral, works with X-Ray/ADOT, Azure Monitor, Cloud Trace |
| Auth | @nestjs/jwt, jose, argon2; OTP codes stored hashed in Redis with TTL | |
| Testing | vitest ^4, @testcontainers/postgresql, @testcontainers/redis, supertest | Nest 12 ESM template defaults to Vitest |
| Lint | oxlint (Nest 12 default) or eslint ^9 + typescript-eslint | |
| Monorepo | pnpm 11.x (needs Node 22+), turbo ^2.11 | |
| Client codegen | Flutter: openapi-generator `dart-dio`. Web: @hey-api/openapi-ts or orval | |

## Why NestJS over the alternatives
- **vs FastAPI (0.16x, Pydantic v2, SQLAlchemy 2.x):** FastAPI has excellent OpenAPI support and Python handles PDF and Excel well. But it puts a second language in a TS-centric monorepo, so validators and types can't be shared with the web apps. It also has no first-class DI or module system for a large RBAC + audit domain, and its job story (Celery/arq/Dramatiq) is a separate stack.
- **vs Go:** Go has the best runtime efficiency and tiny images. But it has weaker ORM and migration ergonomics (sqlc/ent/goose), more boilerplate for RBAC, guards, and interceptors, a thinner Razorpay SDK story, and its OpenAPI-first codegen (oapi-codegen) inverts the workflow. Our load is a managed marketplace, not a high-RPS one, so Go's speed doesn't pay for the slower velocity.
- **NestJS fits these features directly:** guards for RBAC, interceptors for the audit log, modules per bounded context, @nestjs/swagger for spec emission, and BullMQ integration (@nestjs/bullmq). It is the most-hired-for Node framework in India.
- **Prisma 7 over Drizzle:** Drizzle 1.0 is still RC (stable npm is 0.45.x). Prisma 7 removed the Rust engine, which was its main size and cold-start penalty. Prisma Migrate is mature, and Client Extensions give a clean hook for field-level encryption (`$extends` result/query). Use `$queryRawTyped`/TypedSQL for ledger reports.

## Job queue: BullMQ on a Redis-protocol store, not pg-boss and not cloud-native queues
- Redis is needed anyway for OTP TTL, rate limiting, and caching. BullMQ gives Job Schedulers (the 6h metric polling, repeatable and deduped), retries with backoff, rate-limited workers (to respect social API quotas), flows (PDF → upload → notify), and a dashboard.
- **Cloud-native queues (SQS / Service Bus / Pub/Sub):** these would need 3 adapters plus a separate scheduler on each cloud. Rejected.
- **pg-boss 12 (Node >=22.12):** a valid zero-Redis fallback. Keep a `QueuePort` interface so it can be swapped in if a deployment must avoid Redis.
- **Managed store per cloud:**
  - **AWS:** ElastiCache for Valkey (the recommended engine; 9.0/9.1 GA 2026).
  - **GCP:** Memorystore for Valkey (9.0 GA).
  - **Azure:** Azure Managed Redis. Azure Cache for Redis is retiring: Basic/Standard/Premium on 2028-09-30, and new creation is blocked from 2026. Do not provision legacy Azure Cache for Redis.
- **Portability rules:**
  - Use `maxmemory-policy noeviction`.
  - Use a TLS `rediss://` URL.
  - Give queue names a hash tag prefix (`{velvet}`) so cluster mode works on Azure Managed Redis (OSS cluster policy) and in Valkey cluster.
  - BullMQ documented a Valkey 9 regression in Mar 2026. Pin the engine version that CI integration tests pass on (Valkey 8.x is the safe default).

## PDF generation
- Render all PDFs (invoices, portfolios, rate cards) as HTML templates (Handlebars or React-to-static-markup) printed by Playwright Chromium `page.pdf()`. One template system covers brandable and Indic-font layouts (Noto Sans Devanagari/Tamil), which pdfmake handles poorly.
- Run it only in the **worker** container, based on `mcr.microsoft.com/playwright:v1.65.0-noble`. The API image stays slim (node:24-slim / distroless).
- Reuse one browser and open a new context per job. Set a concurrency of 2–4 per 2 GB. Write output to object storage and return a signed URL.
- **Fallback:** pdfmake ^0.2 for plain GST invoices if Chromium memory becomes an issue.

## Cross-cloud ports (adapters chosen by env `CLOUD=aws|azure|gcp`)
- **StoragePort:** S3 / Blob / GCS, with pre-signed uploads for KYC docs.
- **KmsPort:** AWS KMS / Key Vault / Cloud KMS. Envelope encryption: AES-256-GCM DEKs through node:crypto, plus a per-field HMAC blind index for lookup (phone, email, PAN).
- **SecretsPort:** env-injected secrets from each cloud's secret manager.
- **MailPort and OtpPort:** SES/SendGrid/etc. and a WhatsApp BSP (Gupshup/Meta Cloud API).
- **Compute:** containers on ECS Fargate / Azure Container Apps / Cloud Run (worker always-on).
- **Database:** RDS / Azure Flexible Server / Cloud SQL, all Postgres 17.
- **IaC:** OpenTofu or Terraform modules per cloud.

## backend/ structure (pnpm workspace member)
```
backend/
  src/
    main.ts                  # api bootstrap (Fastify adapter, swagger, pino, otel first-import)
    worker.ts                # BullMQ processors + Playwright (separate container/entry)
    instrumentation.ts       # OTel NodeSDK init
    app.module.ts
    config/                  # zod-validated env schema
    common/                  # guards (rbac), interceptors (audit, logging), filters, pipes, decorators
    infra/
      prisma/                # PrismaService + encryption extension
      redis/  queue/         # QueuePort + bullmq adapter (+ pg-boss adapter optional)
      storage/ kms/ mail/ otp/ push/   # ports + aws|azure|gcp adapters
    modules/
      auth/ users/ creators/ brands/ admin-rbac/
      campaigns/ applications/ credits-ledger/
      payments/ payouts/ webhooks/      # Razorpay + RazorpayX, idempotency keys
      kyc/ social-metrics/ notifications/ audit/
      documents/ (pdf) exports/ (xlsx)
    jobs/                    # processors: metrics-poll, pdf-render, export, notify, payout-reconcile
  prisma/ schema.prisma  migrations/  seed.ts
  templates/ pdf/*.hbs  email/*.mjml
  test/ unit/ e2e/ (testcontainers)
  Dockerfile.api  Dockerfile.worker
  openapi/ (generated openapi.json, committed; CI diff check)
packages/
  shared/   # zod schemas, enums, RBAC permission constants, money utils (consumed by backend + web)
  api-client-ts/  # generated from openapi.json
mobile client: openapi-generator dart-dio -> creators app package
turbo.json: build, lint, test, openapi:gen (backend) -> codegen (clients) pipeline
```

## Risks and mitigations
1. **Nest 12 / swagger 12 are new majors** (ESM, TS 6). Lock versions and verify third-party Nest libs (nestjs-zod, bull-board, nestjs-pino) have published 12-compatible releases. Fallback: Nest 11.2.x, which is security-supported.
2. **exceljs is unmaintained** (last release 4.4.0, 2023). Only write files, never parse untrusted uploads, and wrap it behind an ExportPort so a replacement is cheap.
3. **Playwright memory and fonts in containers:** isolate it in the worker, set a job timeout, cap concurrency, and bundle fonts.
4. **Redis-protocol drift across clouds** (Valkey vs Azure Managed Redis): run the CI matrix against Valkey 8 and Redis 7.4 containers, and use hash-tag prefixes.
5. **Money and ledger correctness:** keep credits as an append-only ledger in Postgres with SERIALIZABLE or row-locked transactions, store integer paise, verify Razorpay webhook signatures, and use idempotency keys. Never keep the ledger in Redis.
6. **Unverified figures:** some version numbers come from secondary sources (BullMQ 6.x latest, OTel 3.x package versions). Run `npm view` before scaffolding.

## Sources
- https://endoflife.date/nestjs · https://infoq.com/news/2026/10/nestjs-12-observability · https://github.com/nestjs/swagger/releases
- https://www.prisma.io/blog/announcing-prisma-orm-7-0-0 · https://dev.to/pockit_tools/drizzle-orm-vs-prisma-in-2026-the-honest-comparison-nobody-is-making-3n6g
- https://nodejs.org/en/about/releases/ · https://tech-insider.org/nodejs-lts-24-vs-26-vs-22-which-version-2026/
- https://docs.bullmq.io/changelog · https://www.mintlify.com/taskforcesh/bullmq/redis/compatibility · https://github.com/timgit/pg-boss
- https://aws.amazon.com/about-aws/whats-new/2026/06/amazon-elasticache-valkey-9-1/ · https://docs.cloud.google.com/memorystore/docs/valkey/release-notes
- https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq · https://techcommunity.microsoft.com/blog/azure-managed-redis/-/4458721
- https://testdino.com/blog/playwright-1-65-release · https://playwright.dev/docs/release-notes
- https://www.pistack.xyz/posts/2026-11-06-nodejs-excel-libraries-exceljs-sheetjs-xlsx-populate/
- https://github.com/BenLorantfy/nestjs-zod · https://opentelemetry.io/blog/2026/otel-js-sdk-3-0/
- https://pnpm.io/blog/releases/11.0 · https://turborepo.dev/blog/2-10 · https://npmjs.com/package/razorpay · https://fastapi.tiangolo.com/release-notes/
