> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 03 — Azure production reference architecture (Velvet Pitch) — researched 2026-11-24

## Decisions (TL;DR)
| Need | Pick | Why / note |
|---|---|---|
| Compute (API, worker, Next.js) | **Azure Container Apps (ACA)**, workload-profiles env, Consumption profile, zone-redundant env in **Central India** | Serverless containers, KEDA scaling, revisions/blue-green, managed identity, VNet. AKS = too much ops for 10k users; App Service fine but ACA gives Jobs + KEDA queue scaling in one env. |
| Cron (6h metric poll, monthly credit reset, payout cycles) | **ACA Jobs** (trigger=Schedule, 5-field cron, **UTC**) + event-triggered Jobs (KEDA Service Bus scaler) | Billed per-second only while running; no idle charge. Remember IST=UTC+5:30 when writing cron. Keep idempotency/locks in Postgres (advisory lock) in case of retries. |
| Postgres | **Azure Database for PostgreSQL Flexible Server, PG 17 (or 18)**, General Purpose D2ds_v5 (prod), **zone-redundant HA** in Central India, private access (VNet) | PG18 GA on Flex since Nov/Dec 2025 with in-place MVU; pick 17 if extensions/ORM lag, else 18. Entra ID auth for passwordless. |
| Redis | **Azure Managed Redis (AMR)** Balanced B0/B1 (HA, 2 nodes) | Azure Cache for Redis **Basic/Std/Premium retire 30 Sep 2028** (disabled 1 Oct 2028); **creation blocked for new customers since 1 Apr 2026**; Enterprise tiers retire 31 Mar 2027. AMR is **clustered by default** (ioredis: use Cluster or choose non-clustered policy ≤25GB), Entra ID auth, zone-redundant by default. Confirm AMR offered in Central India in portal. |
| Object storage | **Blob Storage** StorageV2, **ZRS** (or GZRS paired to South India) — containers: `media-public` (served via Front Door), `kyc-private` (no public access, CMK) | KYC: user-delegation SAS (signed with Entra creds, not account key), ≤15 min expiry, read-only, HTTPS only; disable shared-key auth on the account. Soft delete + versioning + immutability policy for KYC if needed. |
| CDN + WAF | **Azure Front Door Premium** (managed WAF rules DRS + bot mgr + Private Link to origins) | Azure CDN Standard from Microsoft (classic) **retires 30 Sep 2027** (no new resources since 1 Oct 2025); Front Door (classic) retires **31 Mar 2027**; Edgio CDN already gone. Standard ($35/mo) = custom WAF rules only; Premium ($330/mo base) needed for managed rules/Private Link. |
| Secrets + keys | **Azure Key Vault** (Premium for HSM-backed keys) — RBAC mode, purge protection, private endpoint | Secrets: FCM service-account JSON, 3rd-party API keys (Instagram/YouTube), Razorpay etc. Keys: KEK for envelope encryption (wrapKey/unwrapKey; app holds DEK cache). Managed HSM only if compliance demands (~$3k+/mo). |
| Email | **Azure Communication Services Email** (custom verified domain, SPF/DKIM/DMARC) | ACS resource **data location = India** is selectable; email content processed in that data location. Event Grid delivery events are global (note for DPDP). |
| Push | **FCM HTTP v1 direct** from worker (firebase-admin), credentials in Key Vault | Cloud-agnostic; Azure Notification Hubs not needed. |
| Queues | **Service Bus Standard** (topics/queues, DLQ, scheduled messages) | Storage Queues cheaper but no DLQ/sessions/scheduled delivery. BullMQ on Redis is an alternative if app already uses it (then skip Service Bus). |
| Observability | **Application Insights (workspace-based) + Log Analytics + Azure Monitor OpenTelemetry Distro** (`@azure/monitor-opentelemetry`) | One `useAzureMonitor()` call in Node; Next.js via `instrumentation.ts`. ACA env logs → Log Analytics. Use sampling + Basic/Auxiliary log tables to cap cost. |
| Registry | **ACR Standard** (Premium if Private Link/geo-rep) | ACA pulls via user-assigned MI (AcrPull). |
| CI/CD | **GitHub Actions + OIDC federated credentials** (`azure/login@v2`, user-assigned MI or Entra app, subject `repo:org/repo:environment:prod`) | No client secrets. Separate identity per env; GitHub Environments with required reviewers for prod. |
| Next.js (brand web + admin) | **ACA** with `output: 'standalone'` image, behind Front Door | Static Web Apps hybrid Next.js is still **preview**, 250 MB app limit, no linked ACA/App Service backends; fine only for pure static export. Admin panel: separate ACA app, Front Door route + WAF IP allowlist or Entra ID (Easy Auth). |
| IaC | **Terraform azurerm 5.x** (5.0.0 GA July 2026; 5.x current) + **Azure Verified Modules** (`Azure/avm-res-*/azurerm`) | 5.0: no resource providers auto-registered by default, deprecated resources removed — pin `~> 5.0`, read upgrade guide. AVM modules: avm-res-app-managedenvironment, avm-res-app-containerapp, avm-res-dbforpostgresql-flexibleserver, avm-res-keyvault-vault, avm-res-storage-storageaccount, avm-res-cdn-profile (Front Door), avm-res-containerregistry-registry. Check each module's supported provider range (some still on 4.x). |
| Security posture | **Defender for Cloud**: CSPM foundational (free) + Defender for Containers, Storage (malware scan on KYC uploads), Key Vault, open-source relational DBs | Malware scanning on upload is useful for KYC/media. |

## Regions / residency
- Primary **Central India (Pune)** — has availability zones (GA 2021); zone-redundant HA for PG Flex supported there.
- DR **South India (Chennai)** — Central India's paired region; **no AZs** (use for geo-redundant backups / GZRS / cold standby). Microsoft also now has **India South Central (Hyderabad)** — check service availability if a zonal secondary is wanted.
- Keep all PII (DB, KYC blobs, logs workspace, ACS data location=India, Key Vault) in India. Front Door is global edge (caching public media only; never route KYC through cached routes — use direct SAS to blob or no-cache route).

## Network
VNet (Central India): subnets for ACA env (/23 or /27 workload profiles), PG delegated subnet, private endpoints (KV, Storage, Redis, Service Bus, ACR). Front Door Premium → ACA via Private Link (ACA env internal). NAT Gateway for stable egress IP (needed if Instagram/YouTube/payout APIs whitelist IPs).

## Backup / DR
- PG Flex: automated backups 7–35 days (set 35), **geo-redundant backup storage** (must be chosen at create time) → geo-restore to South India; optionally cross-region read replica in South India for faster RTO. ZR HA gives ~60-120s failover, RPO≈0 in-region.
- Blob: GZRS or object replication to South India; soft delete (14d), versioning, point-in-time restore for media.
- AMR: treat as cache (rebuildable); enable persistence only if BullMQ jobs depend on it.
- Key Vault: soft delete + purge protection (90d); backups replicate within geography automatically.
- IaC re-deploy for compute; ACR geo-replication (Premium) optional.
- Targets: RPO ≤5 min / RTO ≤4 h (regional disaster), quarterly restore drill.

## Rough monthly cost (USD list, PAYG, verify in calculator for Central India)
| Item | Prod | Staging |
|---|---|---|
| ACA (API 2×0.5vCPU/1GiB min, worker 1, web 2, admin 1, jobs) | ~$150–220 | ~$30–60 (scale to 0) |
| PG Flex D2ds_v5 ZR-HA + 128 GB + geo backup | ~$300–380 | B2s burstable no HA ~$30–40 |
| Azure Managed Redis B0/B1 HA | ~$60–150 (verify) | B0 non-HA ~$30–60 |
| Front Door Premium + WAF + egress | ~$360–450 | FD Standard $35 or share prod profile |
| Blob storage (500 GB hot ZRS + ops) | ~$15–40 | ~$5 |
| Key Vault Premium (HSM keys, ops) | ~$5–20 | ~$5 |
| Service Bus Standard | ~$10 | ~$10 |
| App Insights/Log Analytics (~2–3 GB/day w/ sampling) | ~$150–250 | ~$20–40 |
| ACR Standard | ~$20 | shared |
| ACS Email (~100k mails) | ~$25 | ~$1 |
| Defender plans (Containers, Storage, KV, DB) | ~$60–120 | off / CSPM free |
| NAT GW + private endpoints + DNS | ~$60–90 | ~$20 |
| **Total** | **~$1,200–1,750/mo** | **~$200–350/mo** |
Savings: Front Door Standard instead of Premium (−$295, lose managed WAF rules), 1-yr reserved PG (~−35%), AMR reservation, log sampling.

## App config keys (env vars; secrets via Key Vault refs, never literal)
```
AZURE_CLIENT_ID            # user-assigned MI client id (DefaultAzureCredential picks it)
AZURE_TENANT_ID            # local/CI only
KEY_VAULT_URI=https://kv-velvet-prod.vault.azure.net/
KMS_KEY_NAME=kek-pii       # KEK in Key Vault for envelope encryption
KMS_KEY_VERSION            # optional pin; store key version with each wrapped DEK
AZURE_STORAGE_ACCOUNT=stvelvetprod
AZURE_STORAGE_BLOB_ENDPOINT=https://stvelvetprod.blob.core.windows.net
STORAGE_CONTAINER_PUBLIC=media-public
STORAGE_CONTAINER_KYC=kyc-private
CDN_BASE_URL=https://media.velvetpitch.in
SAS_TTL_SECONDS=600
DATABASE_HOST=psql-velvet-prod.postgres.database.azure.com
DATABASE_NAME=velvet  DATABASE_USER=<MI name>  DATABASE_SSL=require   # token auth
DATABASE_URL               # alt: password-based, from KV secret
REDIS_HOST=<amr>.centralindia.redis.azure.net  REDIS_PORT=10000  REDIS_TLS=true  REDIS_CLUSTER=true
SERVICEBUS_FQDN=sb-velvet-prod.servicebus.windows.net
ACS_ENDPOINT=https://acs-velvet-prod.india.communication.azure.com
EMAIL_SENDER=DoNotReply@mail.velvetpitch.in
FCM_CREDENTIALS_SECRET=fcm-service-account   # KV secret name
APPLICATIONINSIGHTS_CONNECTION_STRING
OTEL_SERVICE_NAME=velvet-api   OTEL_RESOURCE_ATTRIBUTES=deployment.environment=prod
APP_ENV=prod
```

## SDK auth (Node/TS)
- `@azure/identity` `DefaultAzureCredential` chain: Environment → Workload Identity → **Managed Identity** (in ACA; set `AZURE_CLIENT_ID` for user-assigned) → Azure CLI/azd/VS Code (local dev). Prefer `ManagedIdentityCredential` explicitly in prod for faster/deterministic startup.
- Packages: `@azure/keyvault-secrets`, `@azure/keyvault-keys` (CryptographyClient.wrapKey/unwrapKey RSA-OAEP-256), `@azure/storage-blob` (getUserDelegationKey → generateBlobSASQueryParameters), `@azure/service-bus`, `@azure/communication-email` (EmailClient(endpoint, credential)), `@azure/monitor-opentelemetry`.
- Postgres: `credential.getToken("https://ossrdbms-aad.database.windows.net/.default")` as password (refresh <60 min; pg Pool `password` as async fn).
- Redis (AMR): Entra token via `@redis/entraid` / `redis-entraid` or access key from KV.
- RBAC roles for app MI: Key Vault Secrets User + Key Vault Crypto User; Storage Blob Data Contributor (+ Storage Blob Delegator for SAS); Azure Service Bus Data Sender/Receiver; ACS: Contributor-scoped or connection string in KV; AcrPull; PG Entra admin-created role.
- ACA secrets can be Key Vault references (`keyVaultUrl` + identity) → injected as env vars; auto-refresh on revision restart.

## Sources
- Redis retirement FAQ: https://learn.microsoft.com/azure/azure-cache-for-redis/retirement-faq
- Redis retirement blog (creation block 1 Apr 2026): https://techcommunity.microsoft.com/blog/azure-managed-redis/azure-cache-for-redis-retirement-what-to-know-and-how-to-prepare/4458721
- AMR pricing: https://azure.microsoft.com/en-in/pricing/details/managed-redis
- CDN classic retirement: https://learn.microsoft.com/azure/cdn/classic-cdn-retirement-faq
- Front Door classic retirement / migration: https://learn.microsoft.com/azure/frontdoor/migration-faq
- Front Door pricing tiers: https://learn.microsoft.com/azure/frontdoor/understanding-pricing , https://azure.microsoft.com/en-in/pricing/details/frontdoor/
- PG18 GA on Flex: https://techcommunity.microsoft.com/blog/adforpostgresql/postgresql-18-now-ga-on-azure-postgres-flexible-server/4469802
- PG HA: https://learn.microsoft.com/azure/reliability/reliability-postgresql-flexible-server
- ACA jobs: https://learn.microsoft.com/azure/container-apps/jobs ; billing: https://learn.microsoft.com/azure/container-apps/billing
- SWA Next.js limits: https://learn.microsoft.com/azure/static-web-apps/nextjs , https://learn.microsoft.com/azure/static-web-apps/deploy-nextjs-hybrid
- ACS data residency (India geography): https://learn.microsoft.com/azure/communication-services/concepts/privacy
- azurerm 5.0 GA: https://www.hashicorp.com/blog/terraform-azurerm-provider-50-now-generally-available
- Central India AZs: https://news.microsoft.com/source/asia/2021/12/08/microsoft-launches-azure-availability-zones-in-its-central-india-datacenter-region/
- India regions (incl. India South Central): https://news.microsoft.com/source/asia/features/microsofts-newest-india-datacenter-region-goes-live-to-power-the-countrys-ai-economy-and-enable-frontier-firms/

## Open items to verify
- AMR availability + exact SKU price in Central India (portal/calculator).
- AVM module compatibility with azurerm 5.x per module.
- ACS Email availability with India data location for custom domains (create resource and confirm).
- Costs above are estimates from list-price patterns, not a calculator export.
