# Velvet Pitch — GCP (asia-south1, DR asia-south2)

OpenTofu ≥ 1.10, `hashicorp/google` + `google-beta` `~> 8.0`. Contract: `infra/contract/outputs.md`, `infra/contract/env.schema.json`.

## Layout

```
bootstrap/        state bucket + GitHub WIF pool/provider + deploy SA (local state, migrated to GCS by `velvet setup`)
modules/          project-services network artifact-registry run-service run-worker-pool run-job scheduler
                  cloudsql memorystore gcs certs lb-cdn-armor kms secret-manager kyc-scanner observability iam-github
stack/            root module (one per cloud); outputs = contract
envs/<env>/       terraform.tfvars, backend.hcl (bucket <project-id>-tfstate-<env>, prefix stack/<env>)
scanner/          ClamAV KYC scanner image (build context for `kyc-scanner`)
```

## What gets built

| Concern | Resource |
|---|---|
| api (also serves brand web at `/` and admin web at `/admin`, CONTRACT §7) | Cloud Run v2 service, ingress `INTERNAL_LOAD_BALANCER`, Direct VPC egress (private ranges) |
| worker (BullMQ) | Cloud Run worker pool, manual instance count |
| scheduled jobs | Cloud Run Jobs (`<name>-<job>`, worker image, `JOB_NAME`) + Cloud Scheduler (`Asia/Kolkata`, `cron_ist`) |
| migrate | Cloud Run Job `<project>-<env>-migrate` (api image, `pnpm --filter @velvet/backend prisma migrate deploy`, no retries) |
| Postgres | Cloud SQL PG17 Enterprise, REGIONAL (ha) / ZONAL (small), private IP only, `ENCRYPTED_ONLY`, CMEK, PITR, backups in **asia-south2** |
| Valkey | Memorystore for Valkey 8, cluster-mode disabled, PSC auto-connections, TLS (server auth) |
| Storage | GCS `…-media` (public read, CDN), `…-kyc` (CMEK, PAP enforced, versioned), daily Storage Transfer copies to `…-media-dr` / `…-kyc-dr` in asia-south2 |
| Edge | Global external Application LB (EXTERNAL_MANAGED), one serverless NEG for the api service behind two backend services (`site`: Cloud CDN `USE_ORIGIN_HEADERS`; `api`: CDN off), backend bucket + Cloud CDN for `cdn.`, Google-managed cert, HTTP→HTTPS redirect, TLS 1.2+ MODERN |
| WAF | Cloud Armor (see rule order below), Adaptive Protection |
| Keys | Cloud KMS ring `velvet-<env>` (asia-south1): `pii` (KMS_KEY_ID, HSM on ha), `kyc-gcs`, `sql`; ring `velvet-<env>-dr` (asia-south2): `kyc-gcs-dr` |
| Secrets | Secret Manager `velvet-<env>-<KEY>`, user-managed replicas asia-south1 + asia-south2 |
| Malware scan | `kyc-scanner` Cloud Run service (clamd + Node) triggered by Eventarc on KYC object finalize; infected → quarantine bucket |
| Observability | Regional log bucket (asia-south1, 30 d staging / 365 d prod) + sink, uptime check `/v1/health`, alerts (uptime, 5xx ratio, SQL CPU/disk, Valkey memory, job failures, infected uploads) |

## Decisions and caveats

- **Media bucket is public by design.** Cloud CDN backend buckets need public object read, so `public_access_prevention = "inherited"` and `allUsers:objectViewer` are set on the media bucket only. If an org policy enforces public access prevention, add a project-level exception for that bucket. KYC data never goes to the media bucket.
- **Redis TLS CA.** Memorystore uses a private server CA. The stack reads `managed_server_ca` from the instance and passes the PEM chain as `REDIS_TLS_CA` (non-secret env). The app must pass it as ioredis `tls.ca` when set.
- **Postgres TLS.** `DATABASE_URL` uses `sslmode=no-verify` (node-postgres, private CA on a private network); `DIRECT_DATABASE_URL` uses `sslmode=require` (Prisma schema engine).
- **`PORT`** is reserved on Cloud Run and is stripped from the env maps; Cloud Run injects it from the container port (8080).
- **KYC bucket has no retention lock**: DPDP erasure and the ≤ 30-day raw-scan purge must remain possible. Versioning + 7-day soft delete protect against accidental deletes.
- **Admin allow-list** supports at most 4 CIDRs (Cloud Armor subexpression limit). Use a VPN/ZTNA egress range. The same list is passed to the api as `ADMIN_ALLOWED_CIDRS`.

## Routing and caching

| Host | Path | Backend |
|---|---|---|
| `api.<domain>`, `app.<domain>` | `/v1`, `/v1/*`, `/docs`, `/docs/*` | `api` backend service (Cloud CDN off, never cached) |
| `api.<domain>`, `app.<domain>` | everything else | `site` backend service (same NEG, Cloud CDN `USE_ORIGIN_HEADERS`) |
| `admin.<domain>` (when `admin_host_enabled`) | `/` | 302 → `/admin/` |
| `admin.<domain>` | `/v1*`, `/docs*` / everything else | `api` / `site` |
| `cdn.<domain>` | all | backend bucket (media, `CACHE_ALL_STATIC`) |

The origin sends long-lived `Cache-Control` for the edge cache paths (`/_next/static/*`, `/images/*`, `/admin/_next/static/*`, `/admin/images/*`) and `no-cache` for HTML, so `USE_ORIGIN_HEADERS` caches only those. `/v1` never reaches a CDN-enabled backend.

`admin_url` is `https://admin.<domain>/admin` when `admin_host_enabled` (default), otherwise `https://app.<domain>/admin`. `ADMIN_HOSTS` is set to `admin.<domain>` or empty.

## Cloud Armor rule order (lower priority number evaluates first)

| Priority | Rule |
|---|---|
| 100–107 | OWASP CRS v33 preconfigured rules (sqli, xss, lfi, rce, rfi, methodenforcement, scannerdetection, protocolattack), sensitivity 1, deny 403. They also apply to webhooks. |
| 500 | Deny `/admin*` from outside `admin_allowed_cidrs` (only when the list is non-empty) |
| 501 | Deny the `admin.` host from outside `admin_allowed_cidrs` (when non-empty and the admin host is enabled) |
| 800 | Allow the provider webhook paths (`webhook_paths` from app-contract), so they never reach the rate-limit rule |
| 900 | Rate-based ban on `/v1/auth*`: 60 req/min per IP → 429; 180 per 5 min → 10-minute ban |
| default | Allow |

## Payment providers

Razorpay, RazorpayX and Cashfree secrets are Secret Manager placeholders (`__SET_ME__`) until `velvet secrets set` fills them; an unset provider is reported unconfigured by the backend. `cashfree_env` is `sandbox` in staging and `production` in prod.
- **Email**: GCP has no India-region email service. Default `email_provider = "resend"` with `EMAIL_API_KEY` in Secret Manager; `ses` (cross-cloud) and `postmark` are supported.
- **OTLP**: `OTEL_EXPORTER_OTLP_ENDPOINT = https://telemetry.googleapis.com` (Google OTLP endpoint; app authenticates with ADC).
- **KMS key rings cannot be deleted.** After `velvet destroy`, set `keyring_name` to a new value before re-creating the env. WIF pool ids cannot be reused for 30 days.
- **Deletion protection** (Cloud SQL, Cloud Run, Valkey) is on for the `ha` preset; set `size_preset = "small"` or flip it before `velvet destroy`.

## Presets

| | small (staging) | ha (prod) |
|---|---|---|
| api | 0–4 × 1 vCPU / 1 GiB | 1–20 × 2 vCPU / 2 GiB |
| worker pool | 1 × 1 vCPU / 2 GiB | 2 × 2 vCPU / 4 GiB |
| Cloud SQL | db-custom-1-3840 ZONAL, 20 GB, 7 backups | db-custom-2-8192 REGIONAL, 50 GB, 14 backups |
| Valkey | SHARED_CORE_NANO, no replica | STANDARD_SMALL + 1 replica, multi-zone, RDB hourly |
| PII key | SOFTWARE | HSM |

## Operations

```bash
# first time (normally done by `pnpm velvet setup`)
tofu -chdir=infra/gcp/bootstrap init -backend-config=path=$PWD/.velvet/state/gcp-bootstrap-staging.tfstate
tofu -chdir=infra/gcp/bootstrap apply -var-file=../envs/staging/bootstrap.tfvars

# stack
tofu -chdir=infra/gcp/stack init -backend-config=../envs/staging/backend.hcl
tofu -chdir=infra/gcp/stack apply -var-file=../envs/staging/terraform.tfvars -var image_tag=<sha>

# migrations
gcloud run jobs execute "$(tofu -chdir=infra/gcp/stack output -raw migrate_job_name)" --region asia-south1 --wait
```

Deploy (`.github/workflows/deploy.yml`) builds **three** images on GCP: `api` (includes the static web exports), `worker` and `kyc-scanner` (build context `infra/gcp/scanner`, Dockerfile `infra/gcp/scanner/Dockerfile`), all pushed to `image_registry` = `asia-south1-docker.pkg.dev/<project>/velvet`.

DR (asia-south2): restore Cloud SQL from the asia-south2 backup (`gcloud sql backups restore` / `gcloud sql instances clone` with `--region asia-south2`), point a copy of the stack at `region = "asia-south2"`, and use the `…-dr` buckets. See `docs/RUNBOOK.md`.
