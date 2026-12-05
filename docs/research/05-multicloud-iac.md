> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 05 — Multi-cloud IaC, setup CLI, app abstraction, CI/CD (research 2026-11-24)

## 1. Recommendation (TL;DR)
- **IaC: OpenTofu (>=1.10, MPL-2.0, Linux Foundation / CNCF sandbox)**, HCL kept Terraform-compatible so operators can run `terraform` (BSL 1.1, licensor now IBM) if their org requires it. Pin `required_version` to a range both accept and avoid tofu-only syntax in shared modules, except state encryption, which is opt-in in the backend block.
  - Terraform: BSL since Aug 2023; IBM closed HashiCorp acquisition 27 Feb 2025; BSL file names IBM as licensor. Reports (unverified) that the HCP Terraform free tier ended in Mar 2026.
  - OpenTofu: 1.12.x stable (Jun 2026). Extra features: client-side state encryption (1.7+, with KMS key providers in 1.10), provider `for_each`, early variable evaluation (variables allowed in backend blocks, useful for a cloud-agnostic bootstrap), `-exclude`, OCI registry.
  - **CDKTF: deprecated and archived on 10 Dec 2025.** Do not use it. The community fork "CDK Terrain" is risky.
  - Pulumi (Apache-2.0 engine, TypeScript): one-language appeal for a TS monorepo. Against it: a smaller pool of operators can read and debug it, state needs Pulumi Cloud or a self-managed backend, and HCL modules/registry examples for ECS/ACA/Cloud Run are far more abundant. Reject it unless the team strongly prefers TS for infra.
- **Remote state per cloud**
  - AWS: `backend "s3"` with `use_lockfile = true` (native S3 conditional-write lock; DynamoDB locking is deprecated). Use a versioned bucket with SSE-KMS and block public access.
  - Azure: `backend "azurerm"` (blob lease locking) with `use_azuread_auth = true` and OIDC (`use_oidc = true`). Use a storage account with versioning and soft delete.
  - GCP: `backend "gcs"` (native locking) with a versioned bucket and uniform bucket-level access. A CMEK is optional.
  - Optional: OpenTofu `encryption {}` block with an aws_kms / gcp_kms key provider (Azure uses pbkdf2 or an external provider).
- **Runtime**: per-cloud managed containers (Fargate / ACA / Cloud Run) are the primary target. Ship a **Helm chart as a secondary "bring-your-own-Kubernetes" option**, maintained later (phase 2), not in the setup CLI's first release. Reasons: managed containers mean no cluster upgrades, node patching or ingress/cert-manager to run, and lower idle cost. K8s gives portability but adds a large ops burden, and the managed data services (RDS/Cloud SQL/etc.) differ anyway. Precedent: Plane ships an official Helm chart, while Twenty offers community Terraform for AWS/GCP/Azure and no official chart.

## 2. infra/ layout
```
infra/
  README.md
  contract/
    env.schema.json          # single source of truth for the env-var contract (validated by app at boot + CI)
    outputs.md               # documents required module outputs
  modules/                   # cloud-agnostic helpers only (naming, tags, env-contract assembly)
    app-contract/            # input: map of per-cloud values -> output: env map + secret refs (pure HCL locals)
  aws/
    bootstrap/               # state bucket + KMS + GitHub OIDC role (local state, run once by CLI)
    modules/{network,ecr,ecs-service,ecs-job,rds,valkey,s3-cdn,kms,secrets,ses,scheduler,iam-github}/
    stack/                   # root module composing modules; outputs = contract
    envs/{staging,prod}/{backend.hcl,terraform.tfvars}
  azure/
    bootstrap/               # rg + state storage acct + UAMI/federated cred for GitHub
    modules/{network,acr,aca-env,aca-app,aca-job,postgres-flex,managed-redis,blob-frontdoor,keyvault,acs-email,iam-github}/
    stack/
    envs/{staging,prod}/
  gcp/
    bootstrap/               # state bucket + WIF pool/provider + deploy SA
    modules/{network,artifact-registry,run-service,run-job,scheduler,cloudsql,memorystore,gcs-cdn-lb-armor,kms,secret-manager,iam-github}/
    stack/
    envs/{staging,prod}/
  helm/velvet/                # phase 2: api, worker, web, admin, migrate Job hook
```
- Use one root **`stack/` per cloud with `envs/*` holding only backend.hcl and tfvars** (`tofu -chdir=infra/aws/stack init -backend-config=../envs/prod/backend.hcl`), rather than duplicating root modules per env.
- **Identical outputs**: every `stack/outputs.tf` must emit the same names: `app_env` (map, non-secret), `app_secret_refs` (map of name to platform secret ID), `image_registry`, `api_url`, `web_url`, `admin_url`, `cdn_url`, `migrate_job_name`, `deploy_identity`. CI checks `tofu output -json | jq keys` against `contract/outputs.md`. The ECS task def, ACA app and Cloud Run service are all fed from `app_env` plus `app_secret_refs`, so the platform injects secrets as env vars (ECS `secrets[].valueFrom`, ACA `secretRef` with keyVaultUrl and a managed identity, Cloud Run `value_source.secret_key_ref`). The app never calls a secrets SDK.

## 3. Env-var contract
| Key | Scope | Notes |
|---|---|---|
| NODE_ENV, APP_ENV(staging/prod), LOG_LEVEL | common | |
| CLOUD_PROVIDER = aws\|azure\|gcp\|local | common | selects adapters |
| PUBLIC_API_URL, PUBLIC_WEB_URL, PUBLIC_ADMIN_URL, CDN_URL | common | |
| DATABASE_URL (secret), DIRECT_DATABASE_URL (secret, migrations) | common | Prisma 7 |
| REDIS_URL (secret if auth), REDIS_TLS=true, REDIS_CLUSTER=true\|false, QUEUE_PREFIX={velvet} | common | BullMQ hash-tag prefix in braces |
| STORAGE_BUCKET_PUBLIC, STORAGE_BUCKET_PRIVATE, STORAGE_SIGNED_URL_TTL | common | container names on Azure |
| KMS_KEY_ID | common | ARN / Key Vault key URL / GCP key resource name / "local" |
| EMAIL_FROM, EMAIL_PROVIDER = ses\|acs\|resend\|postmark\|smtp | common | |
| JWT_SECRET, ENCRYPTION_* etc. (secret) | common | injected by platform |
| AWS_REGION | aws | creds from task role (no keys) |
| AZURE_STORAGE_ACCOUNT, AZURE_CLIENT_ID (UAMI), AZURE_COMMUNICATION_ENDPOINT | azure | DefaultAzureCredential + user-delegation SAS |
| GCP_PROJECT_ID, GCP_SIGNER_SA_EMAIL, EMAIL_API_KEY (secret) | gcp | signBlob via roles/iam.serviceAccountTokenCreator |
| S3_ENDPOINT, S3_FORCE_PATH_STYLE, SMTP_HOST/PORT | local | MinIO / Mailpit |

## 4. App-side abstraction (NestJS)
- Write **ports and adapters yourself** in `backend/src/infra/cloud/`: `StoragePort` (put/get/delete/head/signedGetUrl/signedPutUrl/publicUrl), `KmsPort` (generateDataKey / decryptDataKey), and `MailPort`. A dynamic Nest module picks the adapter set from `CLOUD_PROVIDER`. Each adapter is about 100-200 LOC, which costs less than adopting a lib with partial coverage.
  - AWS: `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner`; KMS `GenerateDataKey`/`Decrypt`; SES v2.
  - Azure: `@azure/storage-blob` with **user-delegation SAS** (`getUserDelegationKey` + `generateBlobSASQueryParameters`, no account keys); `@azure/keyvault-keys` `CryptographyClient.wrapKey/unwrapKey` (RSA-OAEP-256) on a locally generated AES-256 DEK; `@azure/communication-email`.
  - GCP: `@google-cloud/storage` `getSignedUrl({version:'v4'})` signs through the IAM signBlob API on Cloud Run (no key file; needs TokenCreator on itself); `@google-cloud/kms` `encrypt/decrypt` of the DEK; email via Resend/Postmark/SendGrid HTTP adapter (or SMTP).
  - Local: S3 adapter pointed at MinIO; `LocalKms` = AES-256-GCM wrap with a key from env (dev only, refuses to start if APP_ENV=prod); SMTP to Mailpit.
- **Envelope format** is the same everywhere: `{v:1, kms:'aws|azure|gcp|local', keyId, wrappedDek, iv, tag, ct}` with AES-256-GCM via node:crypto, so data stays decryptable after a key rotation (store keyId/version). Google Tink exists but its JS support is weak; skip it.
- **S3-API-everywhere?** No. GCS interop works with HMAC keys on the XML API (`endpoint https://storage.googleapis.com`), but HMAC keys are long-lived secrets (against keyless/WIF), AWS SDK v3 default checksum headers are known to cause friction, and Azure has no native S3 API. The adapter approach is cleaner.
- Libraries: **flydrive** (AdonisJS, v2.x) has fs/S3/GCS drivers with signed URLs (S3 also has signed upload URLs), but **no first-party Azure driver** in v2. unstorage is KV-oriented (no presigning). @tweedegolf/storage-abstraction covers S3/GCS/Azure but is small and low-activity. Verdict: optionally use flydrive for S3/GCS/local and hand-write Azure, or hand-write all three for uniform presign semantics (preferred).
- **Redis caveat**: Azure Managed Redis is **clustered by default** (OSS cluster policy) and ElastiCache Serverless Valkey is cluster-mode. Memorystore Valkey defaults to Cluster Mode Enabled (Cluster Mode Disabled is available, but the mode is fixed at creation). So always use a BullMQ `prefix: '{velvet}'` (hash tag) and support ioredis `Cluster` when `REDIS_CLUSTER=true`. Azure Cache for Redis (classic) retires 30 Sep 2028 and Enterprise retires Mar 2027, so Azure Managed Redis is the right choice.

## 5. Local dev parity (docker compose, profile-based)
- postgres:17, valkey/valkey:8, **minio** (S3 API; used as "local" storage for all clouds), mailpit (SMTP 1025 / UI 8025), LocalKms (in-process).
- Optional cloud-emulation profiles for adapter integration tests: `--profile aws` localstack (S3/KMS/SES/Secrets), `--profile azure` azurite (Blob only; no Key Vault emulator, so mock `CryptographyClient`), `--profile gcp` fsouza/fake-gcs-server (no signBlob, so test signing with a key-file SA in CI only). Optionally run Valkey in cluster mode (`grokzen`-style or `valkey --cluster-enabled`) to test hash tags.

## 6. Setup CLI (`pnpm velvet setup`)
Implement in `tools/velvet-cli` (TS, `@clack/prompts`, `execa`, `zod`; run with tsx). Bash is too brittle for multi-cloud branching and validation. Flow:
1. Preflight: check node, pnpm, `tofu` (or terraform), `gh`, and the chosen cloud CLI (`aws`/`az`/`gcloud`); verify logged in (`aws sts get-caller-identity`, `az account show`, `gcloud auth list`).
2. Prompts: cloud, then account/subscription/project, region (list fetched from the CLI), env(s) [staging, prod], root domain + subdomains (api., admin., www/apex, cdn.), email provider/from address (GCP: pick Resend/Postmark + API key), sizing preset (small/medium/HA), GitHub repo (auto-detected from git remote).
3. Write `infra/<cloud>/envs/<env>/terraform.tfvars` + `backend.hcl`, `.velvet/config.json` (non-secret answers, committed), and `.env.local` for dev.
4. Bootstrap: `tofu -chdir=infra/<cloud>/bootstrap apply` (local state) creates the state bucket/account, KMS key, and GitHub OIDC trust (AWS IAM OIDC provider + role / Azure UAMI + federated creds per GitHub environment / GCP WIF pool + provider + SA). Then migrate the bootstrap state into the new backend (`init -migrate-state`).
5. `gh api` / `gh secret set --env <env>` / `gh variable set --env`: set CLOUD_PROVIDER, role ARN / client+tenant+subscription IDs / WIF provider+SA, region, and registry. Only identifiers are needed (no long-lived creds). Create GitHub environments with required reviewers for prod.
6. Seed app secrets into Secrets Manager / Key Vault / Secret Manager (generated JWT/encryption keys via crypto.randomBytes, email API key). They are never written to tfvars or the repo.
7. Print DNS records to create (or create them if a Route53/Azure DNS/Cloud DNS zone is chosen), then optionally trigger the first `deploy` workflow (`gh workflow run`).
8. Idempotent: re-running reads `.velvet/config.json` and offers "change region/size/add env".
Precedents: Twenty (AWS/GCP/Azure guides, Azure via community Terraform), Plane (official Helm), Supabase/Infisical/Dify (docker-compose plus Helm/Terraform modules); none ships a full interactive multi-cloud bootstrap, so this is custom.

## 7. CI/CD (GitHub Actions)
- `ci.yml`: lint/typecheck/test (turbo, affected), `tofu fmt -check` + `validate` + tflint + checkov/trivy config for **all three clouds** on every PR (so no cloud bit-rots), plus contract-outputs check.
- `deploy.yml` (on main → staging, tag/manual → prod; `environment:` gate). `permissions: id-token: write, contents: read`. The job reads `vars.CLOUD_PROVIDER` and uses `if:` steps (not a matrix; one cloud per installation):
  1. Build images once (api, worker, web, admin; buildx + cache) and tag with the git SHA.
  2. Auth: `aws-actions/configure-aws-credentials` (role-to-assume) | `azure/login` (client-id/tenant-id/subscription-id, OIDC) | `google-github-actions/auth` (workload_identity_provider + service_account).
  3. Push to ECR | ACR (`az acr login`) | Artifact Registry (`gcloud auth configure-docker`).
  4. `tofu plan` (artifact) then `apply` with `-var image_tag=$SHA` (prod: plan in PR, apply after approval).
  5. **Migrate**: one-off job using the api image, command `pnpm prisma migrate deploy`. AWS uses `aws ecs run-task` (Fargate, migrate task def) + `aws ecs wait tasks-stopped` + check exitCode. Azure uses `az containerapp job start -n <migrate_job_name>` then polls `job execution show` status. GCP uses `gcloud run jobs execute <job> --wait`. Fail the deploy on non-zero.
  6. Roll services: ECS `update-service` (or new task def via tofu) + `services-stable` wait | `az containerapp update --image` | `gcloud run deploy --image` (or let tofu own image tags, the simpler single path).
  7. Smoke test `/health` and invalidate CDN (CloudFront / Front Door purge / Cloud CDN invalidate).
- Mobile (Flutter) builds separately; it only consumes PUBLIC_API_URL per env.

## Sources
- OpenTofu vs Terraform 2026: https://dev.to/mechcloud_academy/opentofu-vs-terraform-in-2026-is-the-fork-finally-worth-it-3nd1 , https://encore.dev/resources/opentofu-vs-terraform-2026 , https://en.wikipedia.org/wiki/OpenTofu , https://www.rackspace.com/blog/why-terraform-licensing-shift-matters-and-what-comes-next
- OpenTofu 1.10 (S3 native lock, OCI, KMS key providers): https://opentofu.org/blog/opentofu-1-10-0/ , https://www.infoq.com/news/2025/07/opentofu-1-10
- CDKTF deprecation: https://github.com/hashicorp/terraform-cdk , https://thenewstack.io/ibm-hashicorp-sunsets-terraforms-external-language-support/ , https://www.env0.com/blog/another-one-bites-the-dust-what-the-cdktf-deprecation-means-for-you
- S3 backend use_lockfile: https://developer.hashicorp.com/terraform/language/v1.11.x/upgrade-guides , https://developer.hashicorp.com/terraform/docs/backends/types/s3
- Pulumi vs OpenTofu: https://www.pulumi.com/docs/iac/concepts/vs/opentofu , https://www.env0.com/guides/pulumi-vs-terraform-vs-opentofu-side-by-side-feature-licensing-and-migration-comparison-2026
- GCS S3 interop/HMAC: https://docs.cloud.google.com/storage/docs/interoperability , https://docs.cloud.google.com/storage/docs/aws-simple-migration
- GCS signBlob signing: https://docs.cloud.google.com/storage/docs/authentication/creating-signatures , https://github.com/salrashid123/gcs_signedurl
- flydrive: https://docs.adonisjs.com/guides/digging-deeper/drive , https://unpkg.com/flydrive@2.1.0/build/drivers/s3/driver.d.ts
- BullMQ cluster hash tags: https://docs.bullmq.io/patterns/redis-cluster
- Azure Cache for Redis retirement / AMR clustered: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- Memorystore Valkey cluster modes: https://docs.cloud.google.com/memorystore/docs/valkey/cluster-mode-enabled-and-disabled
- ACA GitHub Actions / OIDC: https://learn.microsoft.com/azure/container-apps/github-actions
- Twenty self-host clouds: https://twenty.com/developers/section/self-hosting/cloud-providers ; Plane Helm: https://developers.plane.so/self-hosting/methods/kubernetes
