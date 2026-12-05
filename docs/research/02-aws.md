> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 02 — AWS reference architecture for Velvet Pitch (researched 2026-11-24)

Primary region: ap-south-1 (Mumbai, 3 AZ). DR: ap-south-2 (Hyderabad, 3 AZ, opened Nov 2022).
Cost figures are ESTIMATES (USD/month, on-demand). Validate them in the AWS Pricing Calculator for ap-south-1.

## 1. Service picks

| Need | Pick | Why / alternatives rejected |
|---|---|---|
| API + worker compute | **ECS on Fargate** (2 services: `api`, `worker`; plus 1-off scheduled tasks), ARM64/Graviton | App Runner stopped accepting new customers on 2026-04-30 (no new features) -> rejected. EKS adds a $73/mo control plane and ops burden for no gain at this scale. ECS Express Mode (GA Nov 2025, no extra charge) can bootstrap a service. Use a standard ECS service in Terraform for full control: blue/green, rolling updates and ALB rules are not editable in Express Mode. |
| Next.js (brand web + admin) | **Container on ECS Fargate** behind the same ALB/CloudFront (`output: 'standalone'`) | Same pipeline, same VPC, private access to the API, keeps data in India. Amplify Hosting supports Next.js 12-15 SSR without an adapter, but has a 5.72 MB response cap and Node 20/22 only, and you have less control over IAM/VPC. Fine for the marketing site only. OpenNext (SST-maintained, Lambda-based) has the most moving parts. Next 16.2 has a stable Adapter API. Revisit later. Admin panel: separate ECS service or path, behind a WAF IP allow-list plus SSO. |
| Postgres | **RDS for PostgreSQL 16/17, Multi-AZ (instance), db.t4g.medium -> m7g.large** | Predictable, cheapest HA. Aurora Serverless v2 can scale to 0 ACU (since Nov 2024), which is good for **staging**. In prod, the 0.5 ACU minimum plus I/O makes it cost more than t4g for steady load. Revisit Aurora when cross-region replica or Global DB needs grow. |
| Cache / queues / rate limit | **ElastiCache for Valkey** (node-based cache.t4g.small, 1 replica, Multi-AZ) | Valkey nodes cost 20% less than Redis OSS. Serverless Valkey costs 33% less, with a 100 MB minimum. Use **node-based for BullMQ** (serverless has cluster-mode/multi-key constraints with BullMQ; use `{prefix}` hash tags). |
| Object storage | **S3**: `velvet-media-<env>` (public via CloudFront OAC only, bucket private), `velvet-kyc-<env>` (SSE-KMS with dedicated CMK, Block Public Access, Object Lock optional, presigned URL TTL <= 5 min, access logged) | KYC never goes through CloudFront. |
| CDN | **CloudFront** (+ OAC to the media bucket, ALB origin for web/API) | ACM certificate for CloudFront must be in us-east-1 (CloudFront requirement). The ALB certificate is in ap-south-1. |
| Edge security | **AWS WAF** on CloudFront (+ regional WAF on ALB): AWSManagedRulesCommonRuleSet, KnownBadInputs, SQLi, AmazonIpReputationList, rate-based rule on /auth/* and /otp | |
| Ingress | **ALB** (public subnets), targets in private subnets; **Route 53** hosted zone; **ACM** | |
| Secrets | **Secrets Manager** (DB creds w/ RDS-managed rotation, 3rd-party API keys: Razorpay, Meta/IG, YouTube, FCM service account); SSM Parameter Store for non-secret config | Inject via ECS `secrets` (valueFrom ARN). |
| Field-level encryption | **KMS** CMKs: `alias/velvet-<env>-pii` (envelope: GenerateDataKey -> AES-256-GCM in app, store encrypted DEK + ciphertext), `alias/velvet-<env>-kyc-s3`, `alias/velvet-<env>-rds`. Use the AWS Encryption SDK (JS) with data-key caching to cut KMS calls. Multi-Region keys (mrk-) so DR in ap-south-2 can decrypt. |
| Email | **SES v2 (ap-south-1)** with domain DKIM/SPF/DMARC, configuration set -> SNS/EventBridge for bounces/complaints | The sandbox is per Region: 200 messages/day, verified recipients only. Request production access separately for ap-south-1 (and ap-south-2 if used). Typical default after approval is 50k/day. |
| Push | **FCM HTTP v1** called directly from the worker (service-account JSON in Secrets Manager) | Cloud-agnostic. SNS Mobile Push is not needed. |
| Async jobs | **SQS** (+ DLQ) for durable domain events/webhooks (Razorpay, social callbacks); BullMQ on Valkey for in-app jobs if preferred | |
| Scheduled jobs | **EventBridge Scheduler** -> ECS RunTask (or -> SQS message consumed by worker): `rate(6 hours)` metric polling, `cron(0 0 1 * ? *)` in tz `Asia/Kolkata` monthly credit reset, payout cycle cron | Scheduler supports time zones, retries and a DLQ. Jobs must be idempotent: lock in Postgres or Valkey. |
| Observability | **CloudWatch Logs** (JSON logs, 30-day retention prod), Container Insights, **ADOT collector sidecar** -> X-Ray (traces) + CloudWatch metrics (EMF). App uses OpenTelemetry SDK (vendor-neutral) | Alarms -> SNS -> email/Slack (Chatbot). |
| CI/CD | **GitHub Actions + OIDC** (`token.actions.githubusercontent.com`) -> IAM role scoped by `repo:<org>/<repo>:ref:refs/heads/main` / `environment:prod`; build -> **ECR** (immutable tags, scan on push, lifecycle) -> `aws ecs update-service` / ecs-deploy-task-definition; Terraform plan on PR, apply on merge with env approval | No long-lived keys. |
| Account baseline | AWS Organizations (mgmt, prod, staging, security/log-archive), IAM Identity Center, CloudTrail org trail, **GuardDuty** (+ ECS Runtime & S3 & RDS protection), **Security Hub** (FSBP + CIS), AWS Config, IAM Access Analyzer, Inspector (ECR), Budgets alerts. SCP: deny regions other than ap-south-1, ap-south-2, us-east-1 (global/CloudFront/ACM). |

## 2. Network
VPC /16, 3 AZ: public (ALB, NAT), private-app (Fargate), private-data (RDS, Valkey). Prod gets 1 NAT per AZ, or 2 to save cost. Staging gets 1 NAT. Gateway endpoints: S3. Interface endpoints (optional, costs about $7-8 per endpoint per AZ each month): ECR api/dkr, Secrets Manager, KMS, Logs, SQS, STS. They cut NAT data charges and keep traffic private.

## 3. Terraform
- Provider: `hashicorp/aws ~> 6.x` (6.0 GA Jun 2025; multi-region per-resource `region` argument, which helps DR). terraform-aws-modules/vpc currently requires `aws >= 6.28`. Pin `~> 6.28` or higher. Terraform >= 1.10 (S3 native state locking, `use_lockfile = true`, no DynamoDB).
- Modules (terraform-aws-modules, pin exact majors): `vpc`, `ecs` (v7.x; v7.7.0 released 2026-11-23) incl. `//modules/service`, `alb`, `rds`, `elasticache`, `s3-bucket`, `cloudfront`, `acm`, `kms`, `secrets-manager`, `sqs`, `eventbridge`, `ecr`, `iam` (`iam-oidc-provider`, `iam-role` with GitHub OIDC), `wafv2` (community: `aws-ss/wafv2` or raw resources).
- Layout: `envs/{staging,prod}` + shared `modules/`; state in S3 per account.

## 4. Rough monthly cost (ap-south-1, on-demand, USD, ESTIMATE)
Small prod (~10k users):
- Fargate ARM: api 2x(0.5 vCPU/1 GB), web 2x(0.5/1), worker 1x(0.5/1), admin 1x(0.25/0.5) ~ $60-90
- RDS PG Multi-AZ db.t4g.medium + 50 GB gp3 + backups ~ $110-140
- ElastiCache Valkey t4g.small primary+replica ~ $40-50
- ALB ~ $25-35; NAT GW x2 + data ~ $70-100; VPC interface endpoints (optional) ~ $50-100
- CloudFront + S3 (≈200 GB stored, 1 TB egress) ~ $40-120 (India CloudFront egress is pricier than US/EU)
- WAF (2 ACLs + managed rules) ~ $25-40; Secrets Manager (~15 secrets) ~ $6; KMS (3-4 keys + requests) ~ $5-10
- CloudWatch logs/metrics/X-Ray ~ $30-80; GuardDuty+Security Hub+Config ~ $30-60; SES ~ $1-10; Route53 ~ $2
- **Total ≈ $500-800/mo**. 1-yr Compute Savings Plan + RDS RI save 20-35%.
Staging: single-AZ, 1 NAT (or NAT instance), Aurora Serverless v2 min 0 ACU or RDS t4g.micro, Valkey t4g.micro single node, 1 task/service, no interface endpoints -> **≈ $120-200/mo**.

## 5. Backup / DR
- RDS: automated backups with 14-35 day PITR, Multi-AZ. **AWS Backup** plan: daily + monthly snapshots, **cross-region copy to ap-south-2** (and a cross-account vault with Vault Lock for ransomware resistance). Optional cross-region read replica in ap-south-2 (RPO minutes) once revenue justifies it.
- S3: versioning + **CRR to ap-south-2** for both buckets. The KYC replica uses the MRK replica key.
- Valkey: treated as cache/queue. Daily snapshot is enough. Jobs must be re-derivable from Postgres.
- Infra: Terraform can stand up ap-south-2 (pilot-light: VPC, ECR replication, secrets replicated via Secrets Manager multi-region replication). Target RPO ≤ 1 h (snapshot copy) / RTO ≤ 4 h. Run a game-day test every 6 months.
- Route 53 health checks + failover records for the API/web.

## 6. India compliance
- **DPDP Act 2023 + DPDP Rules 2025** (notified 13/14 Nov 2025, phased in over about 18 months). There is no blanket localisation requirement; the government may restrict transfers to notified countries. Obligations: consent/notice, purpose limitation, reasonable security safeguards (encryption, access control, logging), breach notification to the Board and the people affected, and retention/erasure. The Rules require keeping logs for at least 1 year. Children's data needs verifiable parental consent, which matters for teen influencers. Keeping all PII (incl. KYC: PAN/Aadhaar-masked, bank details) in ap-south-1/2 is simple and defensible.
- **RBI payment-data storage directive (Apr 2018 + Jun 2019 FAQ)**: the *entire* payment system data must be stored only in India. It applies to payment system operators/PAs (e.g., Razorpay/Cashfree), not directly to a marketplace merchant. Still: never store card data (PCI-DSS, so use the PA's tokenisation/hosted checkout), keep transaction/payout records in India, and confirm in the PA contract that they comply. Do not send payment/KYC fields to non-India SaaS (logging/APM/analytics). Scrub them at the logger.
- Aadhaar: store only masked or reference values (UIDAI rules). Prefer the KYC vendor's (DigiLocker/Signzy etc.) reference IDs.
- Use SCPs to block non-India regions for data services. CloudFront edge caching of public media only is fine.

## 7. Config keys the app must read
Common: `NODE_ENV`, `APP_ENV` (staging|prod), `AWS_REGION=ap-south-1`, `PORT`, `PUBLIC_BASE_URL`, `API_BASE_URL`, `CORS_ORIGINS`, `LOG_LEVEL`
DB: `DATABASE_URL` (or `DB_HOST`,`DB_PORT`,`DB_NAME`,`DB_USER`,`DB_PASSWORD` from secret), `DB_SSL=require`, `DB_POOL_MAX`
Cache: `REDIS_URL` (rediss://, TLS on), `REDIS_TLS=true`, `QUEUE_PREFIX`
Storage: `STORAGE_PUBLIC_BUCKET`, `STORAGE_KYC_BUCKET`, `CDN_BASE_URL`, `KYC_SIGNED_URL_TTL_SECONDS=300`, `UPLOAD_MAX_BYTES`
KMS: `KMS_PII_KEY_ID` (alias/ARN), `KMS_KYC_KEY_ID`, `KMS_DATA_KEY_CACHE_TTL_SECONDS`
Email: `SES_REGION`, `SES_FROM_ADDRESS`, `SES_CONFIGURATION_SET`
Push: `FCM_PROJECT_ID`, `FCM_SERVICE_ACCOUNT_SECRET_ARN` (or `FCM_CREDENTIALS_JSON` injected)
Queues: `SQS_EVENTS_QUEUE_URL`, `SQS_EVENTS_DLQ_URL`, `SQS_WEBHOOKS_QUEUE_URL`
Jobs: `JOB_NAME` (for RunTask one-offs: metrics-poll|credit-reset|payout-cycle), `METRICS_POLL_INTERVAL_HOURS=6`
Payments/social: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `META_APP_ID`, `META_APP_SECRET`, `YOUTUBE_API_KEY`/OAuth client
Auth: `JWT_SIGNING_KEY` / `JWT_PRIVATE_KEY`, `JWT_ISSUER`, `OTP_PROVIDER_*`
Observability: `OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4317`, `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_ATTRIBUTES=deployment.environment=prod`
Next.js: `NEXT_PUBLIC_API_BASE_URL`, `NEXT_PUBLIC_CDN_BASE_URL`, `ADMIN_ALLOWED_CIDRS` (enforced by WAF)
Credentials: none. Use the ECS task role (IAM) via the default credential chain.

## Sources
- App Runner availability change: https://docs.aws.amazon.com/apprunner/latest/dg/apprunner-availability-change.html
- ECS Express Mode: https://aws.amazon.com/about-aws/whats-new/2025/11/announcing-amazon-ecs-express-mode ; https://docs.aws.amazon.com/AmazonECS/latest/developerguide/express-service-overview.html
- Amplify Next.js support: https://docs.aws.amazon.com/amplify/latest/userguide/ssr-amplify-support.html ; https://docs.aws.amazon.com/amplify/latest/userguide/troubleshooting-SSR.html
- OpenNext: https://opennext.js.org/aws ; https://nextjs.org/blog/nextjs-across-platforms ; https://zenn.dev/aws_japan/articles/nextjs-on-aws-2026
- Aurora Serverless v2 scale to zero: https://aws.amazon.com/about-aws/whats-new/2024/11/amazon-aurora-serverless-v2-scaling-zero-capacity ; https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html
- ElastiCache Valkey pricing: https://aws.amazon.com/about-aws/whats-new/2024/10/amazon-elasticache-valkey ; https://aws.amazon.com/elasticache/pricing/
- SES sandbox/production: https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html ; https://docs.aws.amazon.com/ses/latest/dg/manage-sending-quotas.html
- Terraform AWS provider 6.0: https://www.hashicorp.com/blog/terraform-aws-provider-6-0-now-generally-available
- terraform-aws-modules: https://github.com/terraform-aws-modules/terraform-aws-vpc/blob/master/versions.tf ; https://github.com/terraform-aws-modules/terraform-aws-ecs/releases
- Fargate pricing: https://aws.amazon.com/fargate/pricing/
- Hyderabad region: https://aws.amazon.com/blogs/aws/now-open-the-30th-aws-region-asia-pacific-hyderabad-region-in-india
- DPDP Rules 2025: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf ; https://www.rsm.global/india/node/868
- RBI localisation: https://treelife.in/?p=16560 ; https://www.business-standard.com/article/news-ani/rbi-issues-clarifications-on-data-localisation-circular-119062700235_1.html
