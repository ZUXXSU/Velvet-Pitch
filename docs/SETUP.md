# Velvet Pitch — Operator Setup Guide

This guide takes an empty cloud account to a running `staging` and `prod`, using `pnpm velvet setup` and GitHub Actions.
You pick one cloud per installation: AWS, Azure or GCP. Everything runs in Indian regions.

Contract references: `infra/contract/outputs.md`, `infra/contract/env.schema.json`, `docs/CONTRACT.md` §7 (single api deployable), §9 (payments), §11 (`plugin/`).

---

## 1. What gets deployed

| Piece | Runs as | Notes |
|---|---|---|
| `api` | ECS Fargate service / Container App / Cloud Run service | NestJS on 8080 by default (`PORT`). It serves `/v1`, `/docs`, the **brand web at `/`** and the **admin web at `/admin`** (static exports in `build/web`) |
| `worker` | ECS service / Container App / Cloud Run worker pool | BullMQ consumer |
| `migrate` | ECS task / ACA Job / Cloud Run Job | Runs on the api image: `pnpm --filter @velvet/backend prisma migrate deploy`. Every deploy runs it before the services roll |
| 7 scheduled jobs | EventBridge Scheduler / ACA scheduled Jobs / Cloud Scheduler → Run Jobs | Worker image with `JOB_NAME` (schedule table in `infra/contract/outputs.md` §6) |
| Edge | CloudFront + WAF / Front Door + WAF / global LB + Cloud CDN + Cloud Armor | `api.`, `app.` and `admin.` route to the api; `cdn.` serves media |

Hostnames (defaults): `api.<domain>`, `app.<domain>` (brand web), `admin.<domain>` (admin web; it also lives at `app.<domain>/admin`), `cdn.<domain>` (media).

---

## 2. Prerequisites

### Workstation

| Tool | Version | Check |
|---|---|---|
| Node.js | 24 LTS | `node -v` |
| pnpm | 11 | `pnpm -v` |
| OpenTofu | ≥ 1.10 (Terraform ≥ 1.10 also works; set `VELVET_TF_BIN=terraform`) | `tofu version` |
| Docker + buildx | recent | `docker buildx version` |
| GitHub CLI | recent, logged in with `repo` + `admin:org`/`workflow` scopes | `gh auth status` |
| git | any | repo cloned with an `origin` remote on GitHub |
| Cloud CLI | AWS CLI v2 / Azure CLI / gcloud SDK | see below |

Cloud login:

- **AWS**: `aws configure sso`, then `aws sso login --profile <p>` and `export AWS_PROFILE=<p>`. The identity needs AdministratorAccess on the target account for the first bootstrap. Check with `aws sts get-caller-identity`.
- **Azure**: `az login`, then `az account set --subscription <id>`. You need Owner, or Contributor + Role Based Access Control Administrator, on the subscription. Check with `az account show`.
- **GCP**: `gcloud auth login` and `gcloud auth application-default login`, then `gcloud config set project <id>`. You need Owner on the project, and billing must be enabled.

### Repository hygiene

The root `.gitignore` (owned by backend-core) must contain:

```
.env.local
.velvet/state/
.velvet/tf/
infra/*/bootstrap/backend_override.tf
**/.terraform/
```

The Docker build context is the repo root. Its `.dockerignore` must exclude at least:

```
plugin/
**/node_modules
**/.terraform
.git
.velvet
.env*
velvet_pitch_app
infra
docs
```

`plugin/` holds the local third-party emulators. It must **never** reach a production image, the deploy workflow, the Helm chart or the stacks (CONTRACT §11).

---

## 3. External accounts checklist (start early — PLAN §8)

| Item | Lead time | Needed for | Where it goes |
|---|---|---|---|
| Meta Business Verification + App Review (Instagram Login, Facebook Login, Public Content Access) | 3–6 weeks | social connect, metrics (prod) | `meta_app_id` (tfvars), secret `META_APP_SECRET` |
| Google OAuth verification (YouTube scopes) + YouTube Data API key | 2–6 weeks | YouTube connect/metrics | secret `YOUTUBE_API_KEY` |
| Razorpay KYC + RazorpayX activation (site with T&C / privacy / refund pages) | 1–3 weeks | brand payments, payouts (if Razorpay chosen) | `razorpay_key_id`, `razorpayx_account_no` (tfvars); secrets `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `RAZORPAYX_KEY_ID`, `RAZORPAYX_KEY_SECRET`, `RAZORPAYX_WEBHOOK_SECRET` |
| Cashfree PG + Payouts v2 + Secure ID activation | 1–3 weeks | brand payments, payouts, KYC (if Cashfree chosen) | `cashfree_env` (tfvars); secrets `CASHFREE_APP_ID`, `CASHFREE_SECRET_KEY`, `CASHFREE_WEBHOOK_SECRET`, `CASHFREE_PAYOUT_CLIENT_ID`, `CASHFREE_PAYOUT_CLIENT_SECRET`, `CASHFREE_PAYOUT_PUBLIC_KEY` |
| WhatsApp Business Account + authentication template; TRAI DLT entity, header and templates | 1–2 weeks | OTP go-live | `otp_provider` (msg91 / gupshup), secret `OTP_API_KEY` |
| KYC vendor contract + DPA (Cashfree Secure ID / Signzy / IDfy) | 1–2 weeks | KYC (prod) | `kyc_provider`, secret `KYC_API_KEY` |
| AWS SES production access in ap-south-1 (AWS installs, or GCP using SES) | days | email | AWS Support case |
| Firebase project for FCM | hours | push | `fcm_project_id`, secret `FCM_CREDENTIALS` (service-account JSON) |
| Domain + DNS host access | — | certificates, routing | records printed by the CLI |
| CA sign-off: principal vs marketplace model (GST base, TDS 194J/194C/194-O/194R, s.393 ITA 2025) | — | invoices, payouts | — |
| DPDP: grievance officer, privacy notice, retention policy, processor DPAs; CERT-In point of contact | before May 2027 | launch | `docs/RUNBOOK.md` §6 |
| Apple Developer + Play Console accounts, release keystore | days | mobile releases | GitHub secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` |

Razorpay and Cashfree are each optional; you can configure one or both. The backend lets an admin pick a payment provider only when its secrets are set (anything left as `__SET_ME__` counts as not configured). Admins switch providers at runtime in **Admin → Integrations**.

---

## 4. `pnpm velvet setup` walkthrough

```bash
pnpm install
pnpm velvet setup
```

The CLI is idempotent. A re-run loads `.velvet/config.json` and skips finished steps. Use `--force` to re-seed secrets and `--rebootstrap` to re-apply the bootstrap.

1. **Preflight**: checks the tools and logins listed in §2.
2. **Prompts**:
   - Cloud: `aws` / `azure` / `gcp`.
   - Account / subscription / project: listed from the cloud CLI.
   - Region: India default; DR region is set automatically.
   - Environments: `staging` and/or `prod`.
   - Root domain and subdomains: `api`, `app`, `admin`, `cdn`. You can turn off the separate `admin.` host; the admin web is then served only at `app.<domain>/admin`.
   - Email provider and sender: AWS `ses`, Azure `acs`, GCP `resend` / `postmark` / `ses`. The sender domain defaults to `mail.<domain>`.
   - Size preset per environment: `small` (staging) or `ha` (prod).
   - GitHub repo: detected from `origin`.
   - Admin IP allow-list (CIDRs) and alarm email.
   - Non-secret app IDs: Razorpay key id, RazorpayX account number, Meta app id, FCM project id, OTP provider, KYC provider.
   - Payment providers to configure now: Razorpay, Cashfree, both or none. Cashfree also asks for the environment: `sandbox` for staging, `production` for prod.
3. **Files written** (commit them; they contain no secrets):
   - `.velvet/config.json`
   - `infra/<cloud>/envs/<env>/terraform.tfvars`, `bootstrap.tfvars`, `backend.hcl`
   - `.env.local`, for local development only; git-ignored
4. **Bootstrap** (`infra/<cloud>/bootstrap`) creates the state backend and the GitHub OIDC deploy identity. It starts with local state, then migrates that state into the new backend.
5. **Targeted stack apply** (`module.registry`, `module.secrets`, `module.certs`) creates the registry, secret placeholders and certificates or custom domains.
6. **Secrets**:
   - The JWT Ed25519 key and the webhook secrets you generate yourself are created automatically.
   - Provider keys are prompted for.
   - Anything you skip stays `__SET_ME__`. Fill it later with `pnpm velvet secrets set`.
7. **GitHub**:
   - Creates environments `staging` (deploys from `main`) and `prod` (deploys from `v*` tags, with you as required reviewer).
   - Sets the variables `CLOUD_PROVIDER`, `DEPLOY_REGION` and the cloud identity variables (contract §8).
   - Sets no long-lived credentials.
8. **Output**: prints the DNS validation records and the webhook URLs.

### Per-cloud notes

**AWS** (ap-south-1, DR ap-south-2)
- If the domain is in Route 53, enter the hosted zone id when prompted. The stack then creates every record itself.
- Otherwise, create the ACM validation CNAMEs that the CLI prints. The first full deploy waits up to 4 h for certificate validation.
- Request SES production access for ap-south-1. Until then SES is in sandbox: only verified recipients, 200 emails/day.
- If staging and prod share one AWS account, the second bootstrap sets `create_github_oidc_provider = false`. The CLI handles this.

**Azure** (Central India, DR South India)
- Front Door Premium is the default for prod; it adds managed WAF rules. Staging uses Standard. Set `frontdoor_sku` in tfvars to change this (Premium ≈ $330/mo base).
- Create the `_dnsauth.<host>` TXT records for each Front Door custom domain, plus the CNAMEs to the endpoint. Then add the ACS Email domain records (verification TXT, SPF, DKIM ×2, DMARC).
- Scheduled jobs use UTC cron. `credit-reset` runs at 00:05 UTC on the 1st (05:35 IST).

**GCP** (asia-south1, DR asia-south2)
- Point the `A` records for `api.`, `app.`, `admin.` and `cdn.` at the reserved global IP. Google-managed certificates provision once DNS resolves, which takes 15–60 minutes.
- Email goes through Resend or Postmark (`EMAIL_API_KEY`), or SES.
- GCP deploys build a third image, `kyc-scanner` (ClamAV, from `infra/gcp/scanner`). It scans KYC uploads through Eventarc.

### First deploy

After committing the files:

```bash
git add .velvet/config.json infra/*/envs
git commit -m "chore(infra): velvet setup"
git push origin main
```

That push triggers the `Deploy` workflow for staging. To deploy prod, tag a release (`git tag v1.0.0 && git push --tags`) and approve the `prod` environment in GitHub. You can also run the same pipeline locally with `pnpm velvet deploy staging`.

Next, set the repository variable `STAGING_WEB_URL` (e.g. `https://app.<domain>`). The nightly OWASP ZAP baseline in `security.yml` scans that URL. Then run `pnpm velvet doctor --env staging --dns` to print every DNS record still missing.

---

## 5. Webhook URLs to register with each provider

Register these on the **api host** of each environment:

| Provider | Dashboard section | URL | Secret |
|---|---|---|---|
| Razorpay (PG) | Settings → Webhooks | `https://api.<domain>/v1/webhooks/razorpay` | `RAZORPAY_WEBHOOK_SECRET` |
| RazorpayX (payouts) | RazorpayX → Settings → Webhooks | `https://api.<domain>/v1/webhooks/razorpayx` | `RAZORPAYX_WEBHOOK_SECRET` |
| Cashfree PG | Developers → Webhooks (Payments) | `https://api.<domain>/v1/webhooks/cashfree` | `CASHFREE_WEBHOOK_SECRET` |
| Cashfree Payouts v2 | Payouts → Developers → Webhooks | `https://api.<domain>/v1/webhooks/cashfree-payouts` | `CASHFREE_PAYOUT_CLIENT_SECRET` (Cashfree signs payout webhooks with the payout client secret) |
| Meta | App → Webhooks / Data deletion | `https://api.<domain>/v1/webhooks/meta/deauthorize`, `/v1/webhooks/meta/data-deletion` | `META_APP_SECRET` |
| KYC vendor | vendor console | `https://api.<domain>/v1/webhooks/kyc/<provider>` | `KYC_API_KEY` |

The edge WAF never rate-limits the payment webhook paths on any cloud. The managed rule sets still inspect them, and the backend verifies each signature against the raw body.

To set or rotate a provider secret, use `pnpm velvet secrets set --env <env> --key RAZORPAY_WEBHOOK_SECRET`. It writes the value to the secret store and restarts api and worker.

---

## 6. GitHub configuration summary

| Kind | Name | Set by |
|---|---|---|
| Repo variable | `CLOUD_PROVIDER` | CLI |
| Env variables | `CLOUD_PROVIDER`, `DEPLOY_REGION`, `AWS_DEPLOY_ROLE_ARN` / `AZURE_CLIENT_ID` `AZURE_TENANT_ID` `AZURE_SUBSCRIPTION_ID` / `GCP_WIF_PROVIDER` `GCP_DEPLOY_SA` `GCP_PROJECT_ID` | CLI |
| Repo variable | `STAGING_WEB_URL` (ZAP target), `MOBILE_API_BASE_URL` (per environment, for `mobile.yml`) | operator |
| Secrets | `ANDROID_KEYSTORE_*` (mobile signing), `GITLEAKS_LICENSE` (only for org accounts) | operator |
| Protection | `prod` environment: required reviewer, tag-only deployments | CLI |
| Settings | Enable secret scanning push protection, Dependabot alerts, CodeQL default setup off (workflow-based) | operator |

Workflows:
- `ci.yml`: lint, typecheck and test for affected packages; flutter analyze; OpenAPI drift check; for all three clouds, tofu fmt, tofu validate, tflint, trivy config and the contract outputs check; helm lint; an `e2e-plugin` job that is skipped when `plugin/` is absent.
- `deploy.yml`: OIDC login → registry → buildx (`api`, `worker`, plus `kyc-scanner` on GCP) → cosign sign + provenance → migrate (fails the deploy on non-zero) → apply → health check → CDN purge.
- `security.yml`: gitleaks, Semgrep, CodeQL, osv-scanner, Trivy fs and image scans, syft SBOM, nightly ZAP baseline.
- `mobile.yml`: obfuscated APK, AAB, and iOS without code signing.

---

## 7. Local development

`.env.local` points the app at the root `docker-compose.yml` (Postgres 17 and Valkey) with `CLOUD_PROVIDER=local`. Third-party emulators for payments, social, OTP, KYC, push, email and cloud storage come from `plugin/`; see `plugin/README.md`:

```bash
docker compose -f docker-compose.yml -f plugin/compose.plugin.yml up
```

Production code, images and infrastructure never include `plugin/`.
