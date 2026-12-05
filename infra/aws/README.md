# Velvet Pitch on AWS (OpenTofu)

Primary region **ap-south-1 (Mumbai)**, DR **ap-south-2 (Hyderabad)**. CloudFront certificates and the
CloudFront-scope WAF live in **us-east-1** (AWS requirement; no data stored there except WAF metrics).
Contract: `infra/contract/outputs.md`, `infra/contract/env.schema.json`. No file here contains comments (CONTRACT §12); this README is the documentation.

Normal operators never run these commands by hand: `pnpm velvet setup` and `.github/workflows/deploy.yml` do.

## Layout

```
infra/aws/
  bootstrap/        state bucket (versioned, SSE-KMS, TLS-only) + state KMS key + GitHub OIDC provider + deploy role
  modules/
    network/        VPC /16, 3 AZ public/app/data subnets, NAT (1 small / 3 ha), S3 gateway endpoint, flow logs
    kms/            multi-Region CMKs pii, kyc, rds, logs (+ replicas in ap-south-2), yearly rotation
    ecr/            module.registry: <project>-<env>/{api,worker}, immutable, scan on push
    secrets/        module.secrets: Secrets Manager placeholders velvet/<env>/<KEY> (__SET_ME__) incl. RAZORPAYX_* and CASHFREE_*, replicated to DR
    certs/          module.certs: ACM us-east-1 (app/api/cdn [+admin]) + regional ACM (origin/app/api [+admin])
    rds/            RDS PostgreSQL 17, gp3, KMS, force_ssl, PI, enhanced monitoring; writes DATABASE_URL secrets
    valkey/         ElastiCache Valkey 8.1, TLS + AUTH, noeviction (BullMQ); writes REDIS_URL secret
    s3-cdn/         media + kyc + logs buckets, CRR to DR, GuardDuty Malware Protection (kyc), CloudFront app + cdn distributions
    waf/            CloudFront ACL (webhook label, admin IP allow-list, auth + global rate rules, managed rules) + regional ACL on ALB
    ses/            SES v2 domain identity (Easy DKIM 2048), custom MAIL FROM, configuration set -> SNS
    ecs-service/    Fargate ARM64 service + autoscaling + circuit breaker rollback
    ecs-job/        Fargate task definition for one-off/scheduled runs (module.migrate, module.jobs)
    scheduler/      EventBridge Scheduler (Asia/Kolkata) -> ECS RunTask with JOB_NAME, retries + DLQ
    observability/  log groups (KMS), SNS alarms, ALB/ECS/RDS/Valkey/DLQ/WAF alarms
    backup/         AWS Backup daily (35 d, PITR) + monthly (365 d), cross-region copy to ap-south-2
    iam-github/     GitHub OIDC deploy role + permissions boundary (India + us-east-1 only, no IAM users/keys)
  stack/            root module composing everything; outputs = contract
  envs/{staging,prod}/  terraform.tfvars, backend.hcl (+ bootstrap.tfvars written by the CLI)
```

## Request path (CONTRACT §7: the api serves the brand web at `/` and the admin web at `/admin`)

```
viewer ─► CloudFront "app" (aliases app., api., admin.) + WAF edge ─► origin.<domain> (ALB, CloudFront prefix list only)
                                                                    └─► ECS api :8080 (/v1, /docs, /, /admin)
viewer ─► CloudFront "cdn" (cdn.) + WAF edge ─► OAC ─► S3 media bucket
```

- Only two ECS services exist: `api` and `worker` (plus the `migrate` and scheduled `worker-job` task definitions).
- Default behaviour: CachingDisabled + AllViewer (Host forwarded so the api can apply `ADMIN_HOSTS`).
  Long-cache behaviours for `edge_cache_paths` from `infra/modules/app-contract`
  (`/_next/static/*`, `/images/*`, `/admin/_next/static/*`, `/admin/images/*`).
- The ALB forwards only when `X-Origin-Verify` matches a random secret known to CloudFront.
- `admin_host_enabled` (default `true`) adds `admin.<domain>`; `admin_url` is then `https://admin.<domain>/admin`,
  otherwise `https://app.<domain>/admin`.
- KYC objects never go through CloudFront: the api issues ≤300 s presigned URLs, and reads are denied until
  GuardDuty tags the object `NO_THREATS_FOUND`.

## WAF (edge ACL, priority order)

| Priority | Rule | Effect |
|---|---|---|
| 0 | WebhookPaths | count + label `velvet:webhook` for `webhook_paths` (`/v1/webhooks/{razorpay,razorpayx,cashfree,cashfree-payouts}`) |
| 1 | AdminIpAllowList | only when `admin_allowed_cidrs` is non-empty: blocks `/admin*` and the admin Host from other IPs |
| 2 | AuthRateLimit | 300 req / 5 min / IP on `/v1/auth*` |
| 3 | GlobalRateLimit | 6000 req / 5 min / IP, scoped down to requests without the webhook label |
| 10-40 | AWS managed: IP reputation, Common, KnownBadInputs, SQLi | still evaluated for webhooks |

## Size presets (`size_preset`)

| | small (staging) | ha (prod) |
|---|---|---|
| api / worker tasks | 1-3 / 1 (1 / 0.5 vCPU) | 2-10 / 2 (1 vCPU) |
| RDS | db.t4g.medium single-AZ, 50→200 GB, 7 d PITR | db.m7g.large Multi-AZ, 100→1000 GB, 14 d PITR, deletion protection |
| Valkey | cache.t4g.small, no replica | cache.m7g.large + replica, Multi-AZ failover |
| NAT gateways | 1 | 3 (one per AZ) |
| Log retention | 30 d | 365 d (DPDP R8 / CERT-In 180 d) |
| AWS Backup vault lock (DR) | off | on (governance) |
| Est. cost (USD/mo) | 120-200 | 500-800 |

## Apply order

1. `velvet setup` → `tofu -chdir=infra/aws/bootstrap apply -var-file=../envs/<env>/bootstrap.tfvars`, then migrates
   bootstrap state to `s3://velvet-tfstate-<account>-<env>/bootstrap/<env>.tfstate`.
2. `velvet setup` → `tofu -chdir=infra/aws/stack init -backend-config=../envs/<env>/backend.hcl` and
   `apply -target=module.registry -target=module.secrets -target=module.certs`; seeds secrets; prints
   `dns_validation_records`.
3. Operator creates the ACM validation CNAMEs (skip when `route53_zone_id` is set).
4. Deploy (CI or `velvet deploy <env>`): `-target=module.registry` → push images → `-target=module.migrate
   -var image_tag=<sha>` → `aws ecs run-task` migrate (fail on non-zero exit) → full apply → wait for
   services-stable → smoke `/v1/health` → CloudFront invalidation (`platform.cloudfront_ids` = `<app>,<cdn>`).

The full apply waits up to 4 h on `aws_acm_certificate_validation` if the validation records are missing.

## DNS

`tofu output -json dns_records` (also printed by `velvet doctor --dns`) lists:
ACM validation CNAMEs; CNAMEs `app/api[/admin].<domain>` → CloudFront app distribution, `cdn.<domain>` → CloudFront
cdn distribution; `origin.<domain>` → ALB; CAA for
`amazon.com`; SES DKIM ×3, MAIL FROM MX/SPF, sender SPF and DMARC. Apex domains must use ALIAS/ANAME.

## Scheduled jobs

EventBridge Scheduler runs the worker image (`<project>-<env>-worker-job`) with `JOB_NAME` in timezone
`Asia/Kolkata` using `aws_expression` from `infra/modules/app-contract`. Failed invocations go to the
`<project>-<env>-scheduler-dlq` queue (alarmed). Jobs must exit 0 and be idempotent.

## DR (RPO ≤ 1 h, RTO ≤ 4 h)

- RDS: AWS Backup daily + monthly copies in `<project>-<env>-dr` vault (ap-south-2), RDS CMK replica decrypts them.
- S3: media + kyc replicated with RTC (15 min) to `<bucket>-dr`; KYC replica encrypted with the kyc key replica.
- Secrets: every secret is replicated to ap-south-2. KMS keys are multi-Region.
- ECR: prod replicates `<project>-prod/*` to ap-south-2 (registry-wide setting; enable from one stack per account).
- Failover: restore the latest recovery point in ap-south-2, apply the stack with `region = "ap-south-2"`,
  `dr_region = "ap-south-1"` into a new state key, point DNS at the new distributions. See `docs/RUNBOOK.md`.

## Environment-specific values

| | staging | prod |
|---|---|---|
| `size_preset` | small | ha |
| `cashfree_env` | sandbox | production |
| `admin_host_enabled` | true | true |

Razorpay and Cashfree secrets are individually optional; an unset (`__SET_ME__`) provider is reported unconfigured by
the api health check.

## Notes

- SES starts in the sandbox: request production access for ap-south-1 (PLAN §8).
- The GitHub OIDC provider is account-wide; when staging and prod share an account set
  `create_github_oidc_provider = false` in the second env's `bootstrap.tfvars`.
- Account-level services (GuardDuty detector, Security Hub, Config, CloudTrail org trail, SCPs) belong to the
  AWS Organization baseline and are not created here; the GuardDuty malware plan works with or without a detector.
