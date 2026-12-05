# infra/

OpenTofu (>= 1.10, Terraform-compatible HCL) for Velvet Pitch. The operator picks one cloud with `pnpm velvet setup`.

| Path | What |
|---|---|
| `contract/env.schema.json` | Runtime env-var contract (keys, secrets, per-cloud keys) |
| `contract/outputs.md` | Stack interface: outputs, input variables, fixed module names, secrets, schedules, GitHub variables |
| `modules/app-contract` | Pure HCL: builds `app_env`, `app_secret_refs`, per-service env and the scheduled-job table |
| `aws/` | ECS Fargate (ARM) + ALB + CloudFront/WAF, RDS PG17, ElastiCache Valkey, S3 + GuardDuty malware, KMS, Secrets Manager, SES, EventBridge Scheduler, AWS Backup → ap-south-2 |
| `azure/` | Container Apps (+ Jobs), PG Flexible 17 HA, Azure Managed Redis, Storage (CMK) + Defender, Front Door Premium/Standard + WAF, Key Vault Premium, ACS Email (India), ACR |
| `gcp/` | Cloud Run (api) + worker pool + Jobs/Scheduler, Cloud SQL PG17 HA, Memorystore Valkey, GCS (CMEK) + ClamAV scanner, global LB + Cloud CDN + Cloud Armor, KMS, Secret Manager, Artifact Registry |
| `helm/velvet` | Optional bring-your-own-Kubernetes chart |

Each cloud has the same shape:

```
<cloud>/bootstrap      state backend + GitHub OIDC deploy identity (local state, migrated by the CLI)
<cloud>/modules/*      building blocks
<cloud>/stack          single root module; outputs = contract
<cloud>/envs/<env>/    terraform.tfvars, bootstrap.tfvars, backend.hcl (written by `velvet setup`, committed)
```

## Deployables (CONTRACT §7)

- `api`: NestJS on 8080 by default (`PORT`). It also serves the static brand web at `/` and the admin web at `/admin` from `build/web`.
- `worker`: BullMQ consumer. The same image runs the scheduled jobs with `JOB_NAME`.
- `migrate`: a one-off job on the api image that runs `pnpm --filter @velvet/backend prisma migrate deploy`.

The CDN/WAF fronts the api for `api.`, `app.` and (optionally) `admin.`. It caches `/_next/static/*` and `/images/*` for a long time and never caches `/v1`, `/docs` or HTML. `/admin/*` and the admin host get the `admin_allowed_cidrs` allow-list. `/v1/auth/*` is rate-limited. The payment webhooks are never rate-limited.

## Usage

```bash
pnpm velvet setup                   # interactive, idempotent
pnpm velvet deploy staging          # local equivalent of .github/workflows/deploy.yml
pnpm velvet secrets set --env prod  # rotate / fill provider secrets
pnpm velvet doctor --env prod --dns
```

Manual run (CI does the same):

```bash
tofu -chdir=infra/<cloud>/stack init -backend-config=../envs/<env>/backend.hcl
tofu -chdir=infra/<cloud>/stack apply -var-file=../envs/<env>/terraform.tfvars -var image_tag=<git-sha>
```

Operator docs: `docs/SETUP.md`, `docs/RUNBOOK.md`.
Nothing in `infra/` builds, deploys or references `plugin/`.
