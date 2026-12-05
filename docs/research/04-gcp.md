> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 04 — GCP production reference architecture (Velvet Pitch) — researched 2026-11-24

Region: primary asia-south1 (Mumbai), DR asia-south2 (Delhi). Everything regional; no "asia" multi-region
resources (they can place data outside India). Two projects: velvet-prod, velvet-staging (+ optional velvet-shared
for Artifact Registry / tfstate). Org policy `constraints/gcp.resourceLocations = in:asia-south1-locations,in:asia-south2-locations`.

## 1. Service map (picks)
| Need | Pick | Why / notes |
|---|---|---|
| API (NestJS) | Cloud Run service `api` | Serverless, no cluster ops; min-instances=1 prod, 0 staging. GKE Autopilot only if >~15 services or need sidecar mesh/daemonsets — not justified at 10k users. |
| Web (Next.js brand + admin) | Cloud Run service `web` (standalone output) | Firebase App Hosting regions = us-central1, us-east4, us-east5, asia-east1, asia-southeast1, europe-west4 — **no India region** -> violates residency. Admin served on separate host (admin.*) behind IAP or Cloud Armor IP allowlist. |
| Background worker | Cloud Run service `worker` (Cloud Tasks/Pub/Sub push targets) | Autoscaling, pay per request. If app uses BullMQ (pull), use Cloud Run **worker pools** (now GA; no endpoint, no autoscale) or `worker` service with min=1 + instance-based billing. |
| Scheduled jobs | Cloud Scheduler -> Cloud Run **Jobs** | metrics-poll `0 */6 * * *`, credit-reset `0 0 1 * *` (TZ Asia/Kolkata), payout-cycle (e.g. weekly). Jobs: retries, task parallelism, 24h max per task. |
| Fan-out / async | Cloud Tasks (rate-limited per-creator metric fetch -> worker, respects IG/YT API quotas); Pub/Sub for domain events (campaign.completed, payout.requested) | Cloud Tasks gives per-queue rate/concurrency limits + dedupe; Pub/Sub for 1:N + DLQ. |
| Postgres | Cloud SQL for PostgreSQL 16/17, **Enterprise edition, HA (regional)**, 2 vCPU/8 GB, SSD 50 GB auto-grow, private IP (PSA) | Enterprise = 99.95% SLA (excl. maintenance), PITR 7 days. Enterprise Plus = 99.99% incl. maintenance, data cache, ~2x write, PITR 35 days, near-zero-downtime maintenance — upgrade when revenue justifies (~2-3x cost). AlloyDB: overkill (min ~2 vCPU primary + HA ~ $400+/mo, analytics/columnar not needed). |
| DB connectivity | Cloud SQL Node.js Connector (`@google-cloud/cloud-sql-connector`) with IAM DB auth + private IP; Cloud Run Direct VPC egress (`private-ranges-only`) | No passwords in env; TLS + IAM. Alternatively Auth Proxy sidecar. Use PgBouncer-less: cap pool per instance (max instances x pool <= max_connections). |
| Redis | **Memorystore for Valkey** (cluster-mode-disabled, 1 primary + 1 replica, smallest node) | Valkey is Google's forward path; BullMQ/ioredis compatible. Mumbai + Delhi supported. CUD 20%/1y, 40%/3y. Staging: single nano node, no replica. |
| Object storage | GCS `velvet-prod-media` (public via CDN, uniform access, no public ACL — LB backend bucket) ; `velvet-prod-kyc` (private, CMEK with KMS key, public-access-prevention enforced, retention policy, V4 signed URLs ≤15 min, object versioning) | Signed URLs from Cloud Run need `iam.serviceAccounts.signBlob` (roles/iam.serviceAccountTokenCreator on itself) since no key file. |
| CDN/edge | Global external Application LB (EXTERNAL_MANAGED) + Cloud CDN (media bucket, Next static) + Google-managed certs (Certificate Manager) + serverless NEGs for api/web | Provider 8.x defaults backend_service load_balancing_scheme to EXTERNAL_MANAGED. |
| WAF | Cloud Armor Standard (prod): OWASP preconfigured rules (sqli, xss, lfi, rce), rate-based ban on /auth/*, /otp/*, geo/IP allowlist for admin, Adaptive Protection | ~$5/policy + ~$1/rule + $0.75/M req. Enterprise PAYG later if L7 DDoS. |
| Secrets | Secret Manager (regional secrets or user-managed replication asia-south1+south2), mounted into Cloud Run as env/volume, pinned versions | Third-party API keys (Razorpay, Meta/IG, YouTube, email provider, FCM if non-ADC). |
| Field encryption | Cloud KMS keyring `velvet` in asia-south1; key `kyc-kek` (ENCRYPT_DECRYPT, SOFTWARE or HSM protection level, 90d rotation); envelope: app generates DEK (AES-256-GCM), wraps with KMS, stores wrapped DEK + ciphertext per row; cache unwrapped DEK briefly | Optionally Tink `KmsEnvelopeAead`. Separate key `gcs-kyc-cmek` for bucket CMEK, `sql-cmek` for Cloud SQL CMEK. HSM ($1-2.5/key ver/mo) for PAN/Aadhaar/bank fields. |
| Email | **Amazon SES ap-south-1** (cheapest, $0.10/1k, India region) or **Resend** (best DX, $20/mo 50k); SendGrid killed free plan May-Jul 2025, Essentials from $19.95 | Cross-cloud SES: AWS IAM user key in Secret Manager or (better) AWS STS AssumeRoleWithWebIdentity using Google SA OIDC token — no static keys. |
| Push | FCM HTTP v1 via firebase-admin with ADC (same GCP project = Firebase project) | Runtime SA needs roles/firebasecloudmessaging.admin. FCM is global service (not residency-bound) — keep payloads PII-free. |
| Observability | Cloud Logging (JSON stdout, trace correlation), Cloud Monitoring (uptime checks, SLO alerts, Cloud SQL insights), Cloud Trace via OpenTelemetry (`@opentelemetry/sdk-node` + `@google-cloud/opentelemetry-cloud-trace-exporter` or OTLP to telemetry.googleapis.com), Error Reporting | Log buckets regional (asia-south1) with _Default sink re-routed; 30d retention, audit logs 400d. |
| Images | Artifact Registry (docker, asia-south1), vulnerability scanning, cleanup policies | |
| CI/CD | GitHub Actions + Workload Identity Federation (`google-github-actions/auth@v2`, attribute_condition on repository + ref) -> build, push AR, `gcloud run deploy` / Terraform apply; staging auto, prod via environment approval | No SA keys. Optional Cloud Deploy for canary/traffic splits. |
| Security | Security Command Center Standard (free) + org policies (no SA keys, uniform bucket access, restrict public IP on Cloud SQL, resourceLocations); SCC Premium/Enterprise later (costly, subscription) | Also VPC Service Controls perimeter around KMS/GCS-KYC/SQL (optional, phase 2). |
| DR/backup | Cloud SQL automated backups (custom location **asia-south2**, NOT default multi-region), PITR on, cross-region read replica in asia-south2 (promote on DR); GCS: KYC bucket configurable dual-region asia-south1+asia-south2 (verify pairing) or Storage Transfer to Delhi bucket; Backup and DR service vault for SQL backups (immutability); Terraform redeploy of Cloud Run in asia-south2 | RPO ~minutes (replica), RTO ~1h (manual promote + DNS/LB backend swap). |

## 2. Terraform
- `hashicorp/google` current major **8.x** (8.0 GA 2026-09-22); 7.0 GA Aug 2025. Pin `~> 8.0` (+ google-beta ~> 8.0). Breaking: LB scheme default EXTERNAL_MANAGED, IAP brand/client resources removed, list->set conversions. Upgrade path: latest 7.x -> fix deprecations -> 8.0.
  https://www.hashicorp.com/blog/terraform-provider-for-google-cloud-80-now-generally-available
  https://www.hashicorp.com/blog/terraform-provider-for-google-cloud-7-0-is-now-ga
- Modules: terraform-google-modules (project-factory, network, cloud-run v2 `GoogleCloudPlatform/cloud-run/google//modules/v2`, sql-db `//modules/postgresql`, memorystore (valkey submodule), lb-http `//modules/serverless_negs`, github-actions-runners `//modules/gh-oidc` for WIF, kms, secret-manager, cloud-storage, scheduled-function). Or **Cloud Foundation Fabric** (GoogleCloudPlatform/cloud-foundation-fabric) modules: project, net-vpc, cloudsql-instance, cloud-run-v2, gcs, kms, secret-manager, net-lb-app-ext, iam-service-account, artifact-registry — leaner, pin by git tag; FAST for org bootstrap. Recommendation: Fabric modules for a small team wanting one consistent style; registry modules if team prefers Registry versioning. Remote state in GCS bucket (versioned) in asia-south1.

## 3. Rough monthly cost (USD, asia-south1 ~10-20% above us-central1; verify in calculator)
Prod (~10k users): Cloud Run api+web+worker (min 1 each, 1 vCPU/1-2 GiB) $120-180; Cloud Run Jobs $5;
Cloud SQL Enterprise HA 2vCPU/8GB + 50GB SSD + backups $280-320 (+$140 for Delhi DR replica);
Valkey 2 small nodes $60-120; LB (rules) + CDN egress (~300 GB) $45-70; Cloud Armor Std $20-30;
GCS 200 GB + ops $10; KMS/Secret Manager $10-20; Logging/Monitoring/Trace $20-50; Cloud Tasks/PubSub/Scheduler <$5;
Artifact Registry $5; email $10-20. **Total ≈ $600-850/mo (≈$750-1,000 with DR replica).**
Staging: Cloud Run scale-to-zero $10-30, Cloud SQL Enterprise zonal 1 vCPU/3.75GB ~$55-70, Valkey nano ~$30, LB $20, misc $15 -> **≈ $130-180/mo**. CUDs (Cloud SQL, Valkey, Cloud Run) cut 20-40% at 1-3y.

## 4. App config keys (env)
GCP_PROJECT_ID, GCP_REGION=asia-south1, NODE_ENV/APP_ENV
DB: INSTANCE_CONNECTION_NAME (proj:asia-south1:velvet-pg), DB_NAME, DB_USER (IAM SA user e.g. api-sa@proj.iam), DB_IP_TYPE=PRIVATE, DB_IAM_AUTH=true, DB_POOL_MAX (or DATABASE_URL for local)
REDIS_HOST, REDIS_PORT=6379, REDIS_TLS=true, REDIS_AUTH_MODE=iam|none (Valkey IAM auth token) 
GCS_MEDIA_BUCKET, GCS_KYC_BUCKET, CDN_BASE_URL, SIGNED_URL_TTL_SECONDS=900, SIGNER_SERVICE_ACCOUNT_EMAIL
KMS_KEY_NAME=projects/P/locations/asia-south1/keyRings/velvet/cryptoKeys/kyc-kek (FIELD_ENCRYPTION_KEK), DEK_CACHE_TTL_SECONDS
TASKS_QUEUE_METRICS, TASKS_LOCATION, WORKER_URL, TASKS_INVOKER_SA_EMAIL ; PUBSUB_TOPIC_EVENTS
EMAIL_PROVIDER=ses|resend, EMAIL_FROM, SES_REGION=ap-south-1, AWS_ROLE_ARN (WIF) | RESEND_API_KEY (Secret Manager)
FIREBASE_PROJECT_ID (FCM via ADC)
OTEL_SERVICE_NAME, OTEL_EXPORTER_OTLP_ENDPOINT (or Cloud Trace exporter), LOG_LEVEL
Secrets (Secret Manager -> env): RAZORPAY_KEY_ID/SECRET, META_APP_SECRET, YOUTUBE_API_KEY, JWT signing keys (or KMS asymmetric sign), WEBHOOK_SECRETS.
Next.js web: NEXT_PUBLIC_API_BASE_URL, NEXT_PUBLIC_CDN_URL, API_INTERNAL_URL.

## 5. SDK auth
All Google SDKs use **Application Default Credentials**: on Cloud Run = attached per-service SA (api-sa, worker-sa, web-sa, jobs-sa; least privilege), locally `gcloud auth application-default login` (+ `--impersonate-service-account`). Never ship JSON keys (org policy iam.disableServiceAccountKeyCreation). CI: WIF.
IAM per SA: roles/cloudsql.client + cloudsql.instanceUser, secretmanager.secretAccessor (per secret), cloudkms.cryptoKeyEncrypterDecrypter (key-level), storage.objectAdmin (bucket-level), iam.serviceAccountTokenCreator (self, for signBlob), cloudtasks.enqueuer, pubsub.publisher, firebasecloudmessaging.admin, logging.logWriter, cloudtrace.agent, monitoring.metricWriter, memorystore.dbConnectionUser (if Valkey IAM auth).

## Sources
- Firebase App Hosting locations: https://firebase.google.com/docs/app-hosting/about-app-hosting
- Cloud SQL editions: https://docs.cloud.google.com/sql/docs/postgres/editions-intro
- Cloud SQL pricing: https://cloud.google.com/sql/pricing
- Memorystore Valkey pricing: https://cloud.google.com/memorystore/valkey/pricing
- Cloud Run worker pools: https://cloud.google.com/run/docs/managing/workerpools ; https://cloud.google.com/run/docs/release-notes
- Cloud Armor pricing: https://cloud.google.com/armor/pricing
- SendGrid free plan retirement: https://www.twilio.com/en-us/changelog/sendgrid-free-plan
- Terraform google 8.0: https://www.hashicorp.com/blog/terraform-provider-for-google-cloud-80-now-generally-available
- Terraform google 7.0: https://www.hashicorp.com/blog/terraform-provider-for-google-cloud-7-0-is-now-ga
Unverified (check before build): exact Mumbai prices; KYC dual-region asia-south1+south2 pairing; Valkey smallest node price.
