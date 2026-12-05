# Velvet Pitch — Azure (Central India, DR South India)

OpenTofu ≥ 1.10 · `hashicorp/azurerm ~> 5.0` · backend `azurerm` (blob lease locking, Entra auth).
Contract: `infra/contract/outputs.md`, `infra/contract/env.schema.json`. Env assembly: `infra/modules/app-contract`.

## Layout

```
bootstrap/          state RG + storage account (shared key off) + deploy UAMI w/ GitHub federated credentials
modules/
  identity          app UAMI (all apps/jobs) + storage UAMI (CMK unwrap)
  network           VNet, ACA /23 (delegated), PG /24 (delegated), private-endpoint /24, NAT gateway (static egress IP)
  acr               module.registry — ACR Standard (small) / Premium + geo-replica South India (ha), images api + worker, AcrPull for app UAMI
  keyvault          module.secrets — Key Vault Premium (RBAC, purge protection, 90 d soft delete), HSM keys kek-pii / kek-storage, operator secret placeholders (incl. RazorpayX + Cashfree)
  certs             module.certs — Front Door profile + custom domains (managed certs, TLS 1.2), _dnsauth validation records
  frontdoor         endpoints web + cdn, origin groups (api ACA + blob), routes, cache rule sets, WAF policy, security policy, diagnostics
  aca-env           Container Apps environment (workload profiles, zone redundant on ha)
  aca-app           generic Container App (KV secret refs via UAMI, HTTP probes, HTTP scale rule)
  aca-job           generic Container Apps Job (Manual | Schedule)
  postgres-flex     PG Flexible Server 17, private access, ZR-HA + geo backup (ha), secure transport, extension allow-list
  managed-redis     Azure Managed Redis (EnterpriseCluster policy → non-clustered client view, NoEviction for BullMQ), private endpoint
  storage           StorageV2 ZRS/GZRS, shared key off, CMK (account-level, covers kyc-private), versioning, soft delete, change feed
  defender          Defender for Storage malware scanning on upload (+ optional subscription plan)
  acs-email         Email Communication Services + ACS, data location India, customer-managed domain, sender username
  observability     Log Analytics, App Insights (workspace-based), action group, metric alerts
  iam-github        deploy UAMI + federated credentials + roles (used by bootstrap)
stack/              root module; outputs = contract
envs/{staging,prod} terraform.tfvars + backend.hcl (written by `pnpm velvet setup`)
```

## Deployables (CONTRACT §7: the api serves the web apps)

| Contract name | Azure resource | Notes |
|---|---|---|
| api | Container App `ca-velvet-<env>-api` | ingress 8080, probes `/v1/health`; serves `/v1`, `/docs`, brand web at `/`, admin web at `/admin` |
| worker | Container App `ca-velvet-<env>-worker` | no ingress, min 1 replica |
| migrate | Container Apps Job `velvet-<env>-migrate` (Manual) | api image, `pnpm --filter @velvet/backend prisma migrate deploy` |
| scheduled | Container Apps Jobs `velvet-<env>-<JOB_NAME>` (Schedule) | worker image + `JOB_NAME` |

There are no separate web Container Apps or web images.

## Front Door

Two endpoints, in this order in `platform.frontdoor_endpoints`: `fde-velvet-<env>-web`, `fde-velvet-<env>-cdn`.

| Host | Endpoint | Origin |
|---|---|---|
| `api.<domain>` | web | api Container App |
| `app.<domain>` | web | api Container App |
| `admin.<domain>` (when `admin_host_enabled`, default `true`) | web | api Container App |
| `cdn.<domain>` | cdn | blob container `media-public` |

`admin_url` is `https://admin.<domain>/admin` when `admin_host_enabled`, otherwise `https://app.<domain>/admin`.
`ADMIN_HOSTS` is `admin.<domain>` (or empty) and `ADMIN_ALLOWED_CIDRS` mirrors `admin_allowed_cidrs`.

Web routes on the web endpoint, all to the api origin group:
- `route-web-static`: `edge_cache_paths` from app-contract (`/_next/static/*`, `/images/*`, `/admin/_next/static/*`, `/admin/images/*`), cached for 365 days (`webcache` rule set).
- `route-web-dynamic`: `/v1/*`, `/docs`, `/docs/*`, caching disabled.
- `route-web-html`: `/*` (HTML and everything else), caching disabled. The origin's `Cache-Control: no-cache` is honoured.

`kyc-private` is never routed through Front Door. It is accessed only through user-delegation SAS URLs that expire in 5 minutes or less.

WAF (`mode = Prevention`), custom rules in priority order:
- Priority 1: `adminpathallowlist` (when `admin_allowed_cidrs` is non-empty): block `RequestUri BeginsWith /admin` unless `RemoteAddr` is in the CIDRs.
- Priority 2: `adminhostallowlist` (when CIDRs are set and `admin_host_enabled`): block `Host = admin.<domain>` unless `RemoteAddr` is in the CIDRs.
- Priority 10: `ratelimitauth`: 100 requests per minute per client IP on `/v1/auth/`, excluding `webhook_paths`.
- Priority 20: `ratelimitglobal`: 2000 requests per minute per client IP, excluding `webhook_paths`.

Webhook paths (`/v1/webhooks/razorpay`, `razorpayx`, `cashfree`, `cashfree-payouts`) are excluded from both rate-limit rules through a negated `RequestUri BeginsWith` condition. They are never rate-limited but still go through the managed rule sets.

Premium adds Microsoft DefaultRuleSet 2.1 and Bot Manager 1.1.

## Scheduled jobs — cron is UTC on ACA

| Job | IST | ACA cron (UTC) |
|---|---|---|
| metrics-poll | every 2 h | `30 */2 * * *` |
| token-refresh | 03:00 | `30 21 * * *` |
| trust-nightly | 02:00 | `30 20 * * *` |
| hashtag-refresh | 04:00 | `30 22 * * *` |
| credit-reset | 1st 00:05 → **05:35** | `5 0 1 * *` |
| payout-cycle | 10:00 | `30 4 * * *` |
| retention-sweep | 01:00 | `30 19 * * *` |

00:05 IST on the 1st is 18:35 UTC on the last day of the previous month, which 5-field cron cannot express.
On Azure credit-reset therefore runs at 00:05 UTC on the 1st (05:35 IST, still the 1st in IST). The job is idempotent per IST month.

## Secrets

Key Vault secret names are the env key lower-cased with hyphens (`JWT_PRIVATE_KEY` → `jwt-private-key`).
Operator secrets are created with value `__SET_ME__` and never overwritten by tofu; set them with
`pnpm velvet secrets set` (or `az keyvault secret set --vault-name <kv> --name jwt-private-key --file key.pem`).
Payment secrets: `razorpay-key-secret`, `razorpay-webhook-secret`, `razorpayx-key-id`, `razorpayx-key-secret`,
`razorpayx-webhook-secret`, `cashfree-app-id`, `cashfree-secret-key`, `cashfree-webhook-secret`,
`cashfree-payout-client-id`, `cashfree-payout-client-secret` and `cashfree-payout-public-key`. A provider whose
secrets are still `__SET_ME__` is reported as unconfigured. `CASHFREE_ENV` comes from `cashfree_env`: staging
uses `sandbox`, prod uses `production`.
`database-url`, `direct-database-url`, `redis-url` are written by the stack. Container Apps reference secrets
by versionless URL through the app UAMI; a new revision (deploy or `az containerapp revision restart`) picks up new values.

RBAC: the first principal to apply (the operator in `velvet setup`) gets Key Vault Administrator on the vault;
the CI deploy identity holds Key Vault Administrator at subscription scope from bootstrap.

## Front Door: Premium vs Standard

| | Premium (`Premium_AzureFrontDoor`, prod default) | Standard (`Standard_AzureFrontDoor`, staging default) |
|---|---|---|
| Base price | ≈ $330/mo | ≈ $35/mo |
| WAF | Microsoft DefaultRuleSet 2.1 + Bot Manager 1.1 + custom rules | custom rules only (rate limit on `/v1/auth/`, global rate limit, admin allow-lists) |
| Private Link origins | yes | no |

Switching tiers recreates the profile (custom domains re-validate; plan a DNS window).

## Storage / Front Door anonymous read

Shared-key auth is disabled, so the app signs with user-delegation SAS (`Storage Blob Delegator`). Front Door reads
`media-public` anonymously, which requires `allow_nested_items_to_be_public = true` at account level; only
`media-public` has `blob` access, `kyc-private` is private. Defender for Storage scans every upload (results in blob
index tags). Set `defender_manage_subscription_plan = true` in exactly one env per subscription.

## Network notes

Container Apps ingress for the api is public, because the Front Door origin is the api Container App's FQDN. Postgres and Managed Redis are private
(delegated subnet / private endpoint). Outbound traffic leaves through the NAT gateway static IP — give it to vendors
that allow-list (RazorpayX, KYC vendor). With Premium you can switch origins to Private Link and make the ACA
environment internal.

## Observability

Logs → Log Analytics (30 d small / 365 d ha — CERT-In requires 180 d in India). App Insights connection string is
injected as `APPLICATIONINSIGHTS_CONNECTION_STRING` (Azure Monitor OpenTelemetry distro); `OTEL_EXPORTER_OTLP_ENDPOINT`
is empty by default (OTLP export disabled). Alerts (email action group): api 5xx, api restarts, PG CPU/storage,
Redis memory, Front Door 5xx %.

## DR (South India)

- PG: zone-redundant HA in-region (RPO≈0, 60–120 s failover); geo-redundant backup (ha) → geo-restore to South India.
- Blob: GZRS (ha) → account failover to South India.
- ACR Premium geo-replica in South India (ha).
- Key Vault: replicated within the India geography by Azure.
- Compute: re-apply the stack with `region = "southindia"` and a new state key (see `docs/RUNBOOK.md`).

## Cost (USD/month, list, estimate)

| | prod (`ha`) | staging (`small`) |
|---|---|---|
| Container Apps (api, worker, jobs) | 110–170 | 25–50 |
| PG Flexible | 300–380 | 30–40 |
| Managed Redis | 60–150 | 30–60 |
| Front Door + WAF | 360–450 (Premium) | ~35–60 (Standard) |
| Storage + Defender | 40–120 | 10–20 |
| Logs / App Insights | 150–250 | 20–40 |
| NAT, ACR, KV, ACS | 60–110 | 25–40 |
| **Total** | **≈ 1,200–1,750** | **≈ 200–350** |

## Usage

```bash
pnpm velvet setup                       # bootstrap, tfvars, backend.hcl, secrets, GitHub vars
tofu -chdir=infra/azure/stack init -backend-config=../envs/staging/backend.hcl
tofu -chdir=infra/azure/stack apply -var-file=../envs/staging/terraform.tfvars -var image_tag=<sha>
az containerapp job start -g rg-velvet-staging -n velvet-staging-migrate
```

Normal deploys run in `.github/workflows/deploy.yml` (OIDC → `azure/login`, ACR push, targeted migrate, full apply).
