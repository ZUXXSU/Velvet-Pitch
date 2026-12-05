# Infra contract — stack interface (identical on AWS, Azure, GCP)

This file is binding for `infra/{aws,azure,gcp}/stack`, `tools/velvet-cli` and `.github/workflows/deploy.yml`.
CI (`ci.yml` → `infra-contract` job) checks that every `stack/outputs.tf` declares exactly the outputs in §1.

## 1. Stack outputs

| Output | Type | Sensitive | Meaning |
|---|---|---|---|
| `app_env` | `map(string)` | no | Non-secret env for api/worker (built by `infra/modules/app-contract`). Keys per `env.schema.json`. |
| `app_secret_refs` | `map(string)` | no | Secret env key → platform secret reference. AWS: Secrets Manager ARN. Azure: Key Vault versionless secret URL. GCP: Secret Manager secret id `projects/<p>/secrets/<id>`. |
| `image_registry` | `string` | no | Image prefix; an image is `${image_registry}/${name}:${tag}` with name ∈ `api, worker` (+ `kyc-scanner` on GCP). |
| `api_url` | `string` | no | `https://api.<domain>` |
| `web_url` | `string` | no | `https://app.<domain>` (served by the api service) |
| `admin_url` | `string` | no | `https://admin.<domain>/admin` when `admin_host_enabled`, else `https://app.<domain>/admin` (same api service) |
| `cdn_url` | `string` | no | `https://cdn.<domain>` |
| `migrate_job_name` | `string` | no | AWS: ECS task-definition family. Azure: Container Apps Job name. GCP: Cloud Run Job name. |
| `deploy_identity` | `string` | no | AWS: deploy IAM role ARN. Azure: deploy UAMI client id. GCP: deploy service-account email. |
| `platform` | `map(string)` | no | Cloud-specific values the deploy workflow needs (§4). |
| `dns_records` | `list(object({name=string,type=string,value=string,purpose=string}))` | no | All records the operator must create at their DNS host (CNAME/A to edge, SPF/DKIM/DMARC, verification). Printed by `velvet doctor --dns` and at the end of `velvet deploy`. |
| `dns_validation_records` | same type as `dns_records` | no | Certificate / custom-domain validation records only. Depends only on `module.certs`, so it is known after `velvet setup`'s targeted apply (GCP: A records to the reserved global IP). |

`app_env` + `app_secret_refs` feed every runtime (ECS task def, ACA app/job, Cloud Run service/job). The app never calls a secrets SDK.

## 2. Stack input variables (same names on every cloud)

| Variable | Type | Notes |
|---|---|---|
| `project` | string | default `velvet`; resource name prefix |
| `env` | string | `staging` \| `prod` |
| `region` | string | aws `ap-south-1`, azure `centralindia`, gcp `asia-south1` |
| `dr_region` | string | aws `ap-south-2`, azure `southindia`, gcp `asia-south2` |
| `size_preset` | string | `small` \| `ha` (staging=small, prod=ha) |
| `domain` | string | root domain, e.g. `velvetpitch.in` |
| `api_subdomain` / `web_subdomain` / `admin_subdomain` / `cdn_subdomain` | string | defaults `api` / `app` / `admin` / `cdn` |
| `image_tag` | string | git SHA set by CI; default `bootstrap` |
| `email_provider` | string | aws `ses`, azure `acs`, gcp `resend`\|`postmark`\|`ses` |
| `email_from` | string | `no-reply@mail.<domain>` |
| `email_sender_domain` | string | `mail.<domain>` |
| `github_repo` | string | `owner/name` |
| `admin_allowed_cidrs` | list(string) | `[]` = no IP restriction (SSO+MFA still enforced). Enforced by the edge WAF on `/admin/*` and passed to the api as `ADMIN_ALLOWED_CIDRS` |
| `admin_host_enabled` | bool | default `true`: `admin.<domain>` is an extra host routed to the api service; `ADMIN_HOSTS` is set to it |
| `cashfree_env` | string | `sandbox` \| `production` (default `production`; staging tfvars use `sandbox`) |
| `alarm_email` | string | alert recipient |
| `log_level` | string | default `info` |
| `razorpay_key_id`, `razorpayx_account_no`, `meta_app_id`, `fcm_project_id` | string | non-secret app config, default `""` |
| `otp_provider` | string | default `msg91` |
| `kyc_provider` | string | default `cashfree` |
| `deploy_identity` | string | from bootstrap output; echoed back as stack output |
| cloud-specific | | aws: none extra · azure: `subscription_id`, `tenant_id`, `frontdoor_sku` (`Premium_AzureFrontDoor`\|`Standard_AzureFrontDoor`) · gcp: `project_id` |

## 3. Fixed module names inside each stack (CI/CLI target them)

| Module | Purpose | Targeted by |
|---|---|---|
| `module.registry` | image registry | deploy step 1 (`-target=module.registry`) before image push |
| `module.secrets` | placeholder secrets for operator-provided keys (depends only on KMS/key vault) | `velvet setup` (`-target=module.secrets`) before seeding |
| `module.certs` | certificates / custom domains / edge IP only (AWS: ACM us-east-1 + regional, no validation wait; Azure: Front Door profile + custom domains; GCP: global IP + managed cert) | `velvet setup` (`-target=module.certs`) to print validation records early |
| `module.migrate` | one-off migrate job (api image, `pnpm --filter @velvet/backend prisma migrate deploy`) | deploy step 2 (`-target=module.migrate -var image_tag=<sha>`) before migration |

Bootstrap/local apply: `velvet setup` runs `tofu apply -target=module.registry -target=module.secrets -target=module.certs`, seeds secrets, prints `dns_validation_records`. Full apply happens in `deploy` (CI or `velvet deploy`).
If AWS `route53_zone_id` is set, the AWS stack creates all records itself.

## 4. `platform` map keys

| Cloud | Keys |
|---|---|
| aws | `cloud=aws`, `region`, `cluster`, `subnets` (comma), `security_groups` (comma), `services` (comma ECS service names: `api,worker`), `cloudfront_ids` (comma: app distribution first, then cdn) |
| azure | `cloud=azure`, `region`, `resource_group`, `frontdoor_profile`, `frontdoor_endpoints` (comma: web endpoint, then cdn), `container_apps` (comma: api, worker), `key_vault` |
| gcp | `cloud=gcp`, `region`, `project`, `url_map`, `services` (Cloud Run api service), `worker_pool` |

## 5. Secrets (platform secret store)

Operator-provided (placeholder created by `module.secrets`, value set by `velvet setup` / `velvet secrets set`):
`JWT_PRIVATE_KEY RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET RAZORPAYX_KEY_ID RAZORPAYX_KEY_SECRET RAZORPAYX_WEBHOOK_SECRET CASHFREE_APP_ID CASHFREE_SECRET_KEY CASHFREE_WEBHOOK_SECRET CASHFREE_PAYOUT_CLIENT_ID CASHFREE_PAYOUT_CLIENT_SECRET CASHFREE_PAYOUT_PUBLIC_KEY META_APP_SECRET YOUTUBE_API_KEY OTP_API_KEY KYC_API_KEY FCM_CREDENTIALS EMAIL_API_KEY`
Razorpay and Cashfree secrets are optional individually: a provider whose secrets remain `__SET_ME__` is reported unconfigured by the backend health check (CONTRACT §9).
Infra-derived (value written by the stack): `DATABASE_URL DIRECT_DATABASE_URL REDIS_URL`.

Naming: AWS `velvet/<env>/<KEY>` · Azure Key Vault `<key-lowercase-with-hyphens>` (e.g. `jwt-private-key`) · GCP `velvet-<env>-<KEY>`.
Placeholder value: `__SET_ME__` (stack ignores later value changes; app must refuse to boot on `__SET_ME__` in prod).

## 6. Scheduled jobs (worker image, env `JOB_NAME`)

Source of truth: `infra/modules/app-contract` output `scheduled_jobs`.

| JOB_NAME | IST schedule | Asia/Kolkata cron | UTC cron (Azure) | AWS Scheduler (tz Asia/Kolkata) |
|---|---|---|---|---|
| metrics-poll | every 2 h | `0 */2 * * *` | `30 */2 * * *` | `cron(0 */2 * * ? *)` |
| token-refresh | 03:00 daily | `0 3 * * *` | `30 21 * * *` | `cron(0 3 * * ? *)` |
| trust-nightly | 02:00 daily | `0 2 * * *` | `30 20 * * *` | `cron(0 2 * * ? *)` |
| hashtag-refresh | 04:00 daily | `0 4 * * *` | `30 22 * * *` | `cron(0 4 * * ? *)` |
| credit-reset | 1st 00:05 | `5 0 1 * *` | `5 0 1 * *` ⚠ | `cron(5 0 1 * ? *)` |
| payout-cycle | 10:00 daily | `0 10 * * *` | `30 4 * * *` | `cron(0 10 * * ? *)` |
| retention-sweep | 01:00 daily | `0 1 * * *` | `30 19 * * *` | `cron(0 1 * * ? *)` |

⚠ 00:05 IST on the 1st is 18:35 UTC on the last day of the previous month, which 5-field cron cannot express. On Azure only, credit-reset runs at 00:05 UTC on the 1st (05:35 IST, still the 1st IST). The job is idempotent per IST month.

## 7. Deployables (CONTRACT §7: frontend served by the backend)

| Name | Image | Port | Health |
|---|---|---|---|
| api | `backend/Dockerfile.api` (multi-stage; includes `build/web` from `tools/build-web.mjs`) | 8080 | `GET /v1/health` |
| worker | `backend/Dockerfile.worker` | — | process |
| migrate (job) | api image, cmd `pnpm --filter @velvet/backend prisma migrate deploy` | — | exit code |

There is no separate web service. The api serves `/v1`, `/docs`, the brand web at `/` and the admin web at `/admin`.
Hostnames: `api.`, `app.` and (when `admin_host_enabled`) `admin.` all route to the api service through the CDN/WAF; `cdn.` → media bucket.

Edge rules (all clouds):
- Long cache: `/_next/static/*`, `/images/*`, `/admin/_next/static/*`, `/admin/images/*`.
- No cache: `/v1/*`, `/docs*`, HTML (everything else; origin `Cache-Control: no-cache` honoured).
- `/admin/*` and the `admin.` host: WAF IP allow-list from `admin_allowed_cidrs` when non-empty.
- Rate limit on `/v1/auth/*`; webhook paths `/v1/webhooks/razorpay`, `/v1/webhooks/razorpayx`, `/v1/webhooks/cashfree`, `/v1/webhooks/cashfree-payouts` are evaluated before every rate-limit rule and never rate-limit blocked (managed rule sets still apply).
- Nothing under `plugin/` is ever built, deployed or referenced (CONTRACT §11).

## 8. GitHub environment variables (set by `velvet setup`, no long-lived credentials)

Repo-level: `CLOUD_PROVIDER`.
Per environment (`staging`, `prod`): `CLOUD_PROVIDER`, `DEPLOY_REGION`, and
- aws: `AWS_DEPLOY_ROLE_ARN`
- azure: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
- gcp: `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `GCP_PROJECT_ID`

## 9. Bootstrap (per cloud, per env, local state then migrated)

Bootstrap variables: aws `project env region github_repo create_github_oidc_provider(bool, default true)` · azure `project env region subscription_id tenant_id github_repo` · gcp `project env region project_id github_repo`.
Files: `infra/<cloud>/envs/<env>/bootstrap.tfvars` (written by CLI). `infra/<cloud>/bootstrap/backend.tf` declares `backend "local" {}`; the CLI initialises it with `-backend-config=path=<root>/.velvet/state/<cloud>-bootstrap-<env>.tfstate`, applies, then writes a transient `backend_override.tf` (remote backend type, git-ignored) and runs `init -migrate-state -force-copy -backend-config=../envs/<env>/backend.hcl -backend-config=key=bootstrap/<env>.tfstate` (gcp: `prefix=bootstrap/<env>`).

`infra/<cloud>/bootstrap` creates the state backend + GitHub OIDC deploy identity (subject `repo:<owner>/<repo>:environment:<env>`; staging also trusts `ref:refs/heads/main` for plans).
Bootstrap outputs: aws `state_bucket`, `state_kms_key_arn`, `deploy_role_arn` · azure `state_resource_group`, `state_storage_account`, `state_container`, `deploy_client_id`, `tenant_id`, `subscription_id` · gcp `state_bucket`, `wif_provider`, `deploy_service_account`.
Bootstrap state key: aws/azure `bootstrap/<env>.tfstate`, gcp prefix `bootstrap/<env>`. Stack key: `stack/<env>.tfstate` (gcp prefix `stack/<env>`).

## 10. Additions to PLAN §6 made by infra

`PORT`, `JOB_NAME`, `DIRECT_DATABASE_URL`, `EMAIL_API_KEY`, `REDIS_TLS_CA` (GCP only). From CONTRACT §7/§9: `ADMIN_HOSTS`, `ADMIN_ALLOWED_CIDRS`, `CASHFREE_ENV` + the Razorpay X / Cashfree secrets. Backend-core should read them (see `env.schema.json`).
Root `package.json` needs script `"velvet": "pnpm --filter @velvet/velvet-cli exec tsx src/index.ts"` (owned by backend-core).
