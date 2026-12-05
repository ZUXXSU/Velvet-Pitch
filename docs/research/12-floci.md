> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 12 — Floci: local cloud emulators for AWS, Azure and GCP (research, 2026-11-24)

**Scope.** Which Floci emulators to run for every cloud service Velvet Pitch uses in local and dev. The emulators live in `plugin/cloud/` and the compose block lives in `plugin/compose.plugin.yml` (CONTRACT §11). The backend keeps only its real `aws|azure|gcp` adapters and reads the §10 endpoint keys.

**Legend.** ✅ = stated in Floci docs/README. ⚠️ = inferred or not documented, so verify in a spike. ❌ = not supported.

---

## 1. What Floci is

| | |
|---|---|
| What | A family of free, open-source local cloud emulators. It positions itself as a drop-in LocalStack alternative ("swap the image and keep going"). It needs no account, auth token or paid feature gates. It also accepts LocalStack env vars, init paths (`/etc/localstack/init`) and `/_localstack/*` endpoints. |
| Org / repos | https://github.com/floci-io — `floci` (AWS, :4566), `floci-az` (Azure, :4577), `floci-gcp` (GCP, :4588), `floci-oci` (OCI, :4599) |
| Docs | https://floci.io/floci/ · https://floci.io/floci-az/ · https://floci.io/floci-gcp/ |
| License | MIT, all repos |
| Maturity | `floci-io/floci`: about 32.1k stars, 3.6k forks and 6,143 commits. Stable releases ship on the 15th and the last day of each month: 2.5.0 (2026-11-15), 2.4.0 (10-31), 2.3.0 (10-15), 2.2.0 (10-06), 2.1.0 (09-15). There is also a `nightly` tag. The old `hectorvent/floci` image is deprecated. Runtime is Quarkus (Java) native images, multi-arch amd64/arm64. |
| Images | `floci/floci:<x.y.z>` (plus `-compat` with the AWS CLI and boto3; `-baseline` for older ARM64) · `floci/floci-az:<x.y.z>` (plus `-compat` with the az CLI) · `floci/floci-gcp:<x.y.z>` · optional UI `floci/floci-ui:0.7.0` (:4500). All three also serve a UI at `/_floci/ui`. |
| Not on npm | No Node SDK is needed. You point the official AWS, Azure and GCP SDKs at it. |

**Verdict.** Floci covers all three clouds. Every service on the Velvet Pitch list has an emulator, with **three gaps**:
1. Azure Communication Email captures messages but never delivers them; it has no SMTP relay.
2. GCP Cloud Tasks does not dispatch tasks.
3. GCS V4 signed URLs are not cryptographically verified.

So Floci can replace MinIO, the local KMS, LocalStack, Azurite and fake-gcs-server. **Keep Mailpit** as the inbox, and add one small Cloud Tasks dispatcher only if Velvet Pitch needs tasks delivered locally (§5).

## 2. Service coverage for Velvet Pitch

### AWS — `floci/floci` :4566
| Service | Status | Notes |
|---|---|---|
| S3 | ✅ | Versioning, multipart, presigned GET/PUT, Object Lock, notifications, CORS config (stored). Supports both path-style and virtual-host. Signature checks are off by default (`FLOCI_SERVICES_S3_ENFORCE_AUTH` / `FLOCI_AUTH_VALIDATE_SIGNATURES`). Object size limit is about 2 GiB in `memory` mode. Not modelled: access points, replication, lifecycle transitions. |
| KMS | ✅ | Encrypt, Decrypt, Sign, Verify, GenerateDataKey, aliases. Covers envelope encryption. |
| SES v1 + SESv2 | ✅ | Shared state across both APIs. Email identities verify instantly, and senders must be verified. Captured mail is listed at `GET /_aws/ses`. Can relay to SMTP via `FLOCI_SERVICES_SES_SMTP_HOST/PORT/USER/PASS/STARTTLS`, which fits Mailpit. No DKIM signing, no inbound mail, no real bounces (only simulator addresses). |
| SQS / SNS | ✅ | Standard and FIFO queues, DLQ, batch. SNS delivers to SQS, Lambda or HTTP. |
| Secrets Manager / SSM Parameter Store | ✅ | Versioning and tags. |
| EventBridge Scheduler | ✅ | Schedule groups, flexible windows, retry policies, DLQ. |
| ECS | ✅ (real Docker) | Needs `/var/run/docker.sock`. Not needed for Velvet Pitch local. |

### Azure — `floci/floci-az` :4577
| Service | Status | Notes |
|---|---|---|
| Blob | ✅ | CRUD and ADLS Gen2. **User delegation key and SAS are validated**, as are service SAS signature, expiry and permissions. SharedKey headers are not verified. User delegation keys stop working after an emulator restart (process-local secret). Account SAS is only partly modelled. No versioning or tiers. Routing: path-style `/{account}` or the Host header `{account}.blob.core.windows.net`. |
| Key Vault keys (wrap/unwrap) | ✅ | RSA, EC and oct keys: encrypt/decrypt, sign/verify, wrapKey/unwrapKey (RSA-OAEP-256 for RSA). Also secrets, certificates, rotation and Managed HSM. Key material is stored in plaintext, and access policies are not enforced. Routing: `/{account}-keyvault` path, or Host `{vault}.vault.azure.net` with TLS on :443. |
| Communication Services Email | ✅ (capture only) | `/emails:send` and operation polling. Messages are inspected at `GET /emailMessages`. **No SMTP relay or delivery.** The access key is not validated. |
| Service Bus | ✅ | Queues, topics and subscriptions. The AMQP data plane runs through an Artemis sidecar on :5673, or a management-only mock. |
| Entra ID / Managed Identity | ✅ | OIDC token endpoint `{base}/{tenant}/oauth2/v2.0/token`, JWKS, IMDS. |

### GCP — `floci/floci-gcp` :4588 (gRPC and REST on one HTTP/2 port)
| Service | Status | Notes |
|---|---|---|
| GCS | ✅ | REST JSON and XML, gRPC v2, resumable uploads. **V4 signed URLs: Floci checks expiry only, not the signature.** Virtual-host format is `{bucket}.localhost.floci.io`. |
| Cloud KMS | ✅ | Symmetric AES-256-GCM encrypt/decrypt, asymmetric sign/decrypt, MAC, import jobs. No automatic rotation, no raw encrypt, no HSM. |
| Secret Manager | ✅ | `SECRET_MANAGER_EMULATOR_HOST` |
| Pub/Sub | ✅ | `PUBSUB_EMULATOR_HOST` (gRPC and REST) |
| Cloud Tasks | ⚠️ control plane only | Queues and tasks are stored, but **tasks are not dispatched**: `RunTask` only increments `dispatchCount`. No retry or backoff. |
| Others | ✅ | Firestore, Datastore, Scheduler, IAM/STS, Cloud Run, Cloud SQL and more. |

## 3. Operations: persistence, seeding, health

| | AWS (`floci`) | Azure (`floci-az`) | GCP (`floci-gcp`) |
|---|---|---|---|
| Persistence | `FLOCI_STORAGE_MODE=memory\|persistent\|hybrid\|wal`, `FLOCI_STORAGE_PERSISTENT_PATH` | `FLOCI_AZ_STORAGE_MODE`, `FLOCI_AZ_STORAGE_PATH` (default `/app/data`); per-service override, e.g. `FLOCI_AZ_STORAGE_SERVICES_BLOB_MODE` | `FLOCI_GCP_STORAGE_MODE`, `FLOCI_GCP_STORAGE_PERSISTENT_PATH` |
| Init / seed | `/etc/floci/init/{boot,start,ready,stop}.d/*.sh\|*.py`. Use the `-compat` image to get `aws` inside the hooks. State at `GET /_floci/init`. | Not documented ⚠️. Seed from a one-shot `seed` container using the az CLI (`-compat`) or a Node script. | Not documented ⚠️. Seed from a one-shot container. |
| Health | `GET /_floci/health` (always UP). Readiness is `GET /_floci/init` returning `completed.ready:true`, which the image HEALTHCHECK uses. | Not documented ⚠️. Probe a TCP port, or `GET /devstoreaccount1?comp=list`. | `GET /_floci/health`, `/health` |
| Reset | `POST /_floci/state/reset` | ⚠️ | `POST /_floci/state/reset` |
| TLS | `FLOCI_TLS_ENABLED`, `FLOCI_TLS_CERT_PATH/KEY_PATH`; local CA at `GET /_floci/ca.pem`. Its own certificate will **not** sign public names. | `FLOCI_AZ_TLS_ENABLED`, `FLOCI_AZ_HOSTNAME`; certificate at `GET /_floci/tls-cert` | Has a TLS page ⚠️ |
| Hostname | `FLOCI_HOSTNAME=floci`, so returned URLs such as QueueUrl resolve from other containers | `FLOCI_AZ_HOSTNAME` | `FLOCI_GCP_HOSTNAME`, `FLOCI_GCP_BASE_URL` |

## 4. Compose block: `plugin/compose.plugin.yml`

```yaml
services:
  floci:                                   # AWS: S3, KMS, SES/SESv2, SQS, SNS, Secrets, SSM, Scheduler
    image: floci/floci:2.5.0-compat        # pin; -compat gives aws CLI to init hooks
    ports: ["4566:4566"]
    environment:
      FLOCI_DEFAULT_REGION: ap-south-1
      FLOCI_HOSTNAME: floci
      FLOCI_STORAGE_MODE: hybrid
      FLOCI_STORAGE_PERSISTENT_PATH: /var/lib/floci
      FLOCI_SERVICES_SES_SMTP_HOST: mailpit
      FLOCI_SERVICES_SES_SMTP_PORT: "1025"
      FLOCI_SERVICES_SES_SMTP_STARTTLS: DISABLED
    volumes:
      - floci-aws:/var/lib/floci
      - ./plugin/cloud/aws/init:/etc/floci/init:ro     # ready.d/01-seed.sh: buckets, KMS key+alias, SES identity, queues, secrets
    networks:
      default:
        aliases: [s3.localhost.floci.io]   # same name resolves to floci in-container and to 127.0.0.1 on host → presigned URLs work for both
    healthcheck:
      test: ["CMD-SHELL", "curl -fs http://localhost:4566/_floci/init | grep -q '\"ready\":true'"]
      interval: 5s
      retries: 30

  floci-az:                                # Azure: Blob, Key Vault, Communication Email, Service Bus, Entra
    image: floci/floci-az:<pin>
    ports: ["4577:4577", "5673:5673"]
    environment:
      FLOCI_AZ_HOSTNAME: floci-az
      FLOCI_AZ_TLS_ENABLED: "true"         # Node Key Vault + @azure/identity refuse bearer auth / authority over http
      FLOCI_AZ_STORAGE_MODE: hybrid
    volumes: [floci-az:/app/data]          # also caches the generated TLS cert (data/tls/)

  floci-gcp:                               # GCP: GCS, Cloud KMS, Secret Manager, Pub/Sub, Cloud Tasks
    image: floci/floci-gcp:<pin>
    ports: ["4588:4588"]
    environment:
      FLOCI_GCP_HOSTNAME: floci-gcp
      FLOCI_GCP_BASE_URL: http://localhost.floci.io:4588
      FLOCI_GCP_DEFAULT_PROJECT_ID: velvet-local
      FLOCI_GCP_STORAGE_MODE: hybrid
    volumes: [floci-gcp:/app/data]
    networks:
      default:
        aliases: [localhost.floci.io]      # root suffix = "no bucket" endpoint; host browser resolves it to 127.0.0.1

  mailpit:                                 # inbox UI for SES relay (+ forwarder for Azure Email, §5)
    image: axllent/mailpit:<pin>
    ports: ["8025:8025", "1025:1025"]

  cloud-seed:                              # one-shot: Azure/GCP resources (no native init hooks there)
    build: ./plugin/cloud/seed             # Node 24: create containers, KV keys, SB queues, GCS buckets, KMS keyring/key, secrets
    depends_on: { floci-az: {condition: service_started}, floci-gcp: {condition: service_started} }
    restart: "no"

  backend:                                 # overlay of the root service — config only
    env_file: [plugin/env/local.env]
    depends_on: { floci: {condition: service_healthy} }
    volumes: [./plugin/cloud/certs:/plugin-certs:ro]

volumes: { floci-aws: {}, floci-az: {}, floci-gcp: {} }
```

⚠️ **Verify the network-alias trick in the spike.** The aliases make the same URL work for the backend container and for the browser, which matters for presigned and SAS URLs. The point to check is that a Docker alias wins over public DNS inside the network; the `*.localhost.floci.io` names resolve publicly to 127.0.0.1. For S3, the Floci docs describe `s3.localhost.floci.io` as a root suffix, which means "no bucket in host". For Azure Blob, keep `localhost:4577` for host clients.

## 5. Complements (only where Floci falls short)

| Gap | Recommendation |
|---|---|
| Mail inbox UI; Azure Email is never delivered | Keep **Mailpit**. SES relays to it natively. For Azure Email, add a tiny `plugin/cloud/az-email-forwarder` that polls `GET floci-az:4577/emailMessages`, sends each message to Mailpit SMTP, then deletes it. GCP has no mail service. |
| Cloud Tasks does not dispatch | Only if Velvet Pitch relies on GCP tasks hitting HTTP targets locally: run `ghcr.io/aertje/cloud-tasks-emulator`, which dispatches HTTP tasks, behind the same endpoint key. The alternative is a plugin dispatcher that polls Floci `ListTasks`. |
| GCS signed-URL signature not verified; S3 SigV4 off by default | Set `FLOCI_SERVICES_S3_ENFORCE_AUTH=true` in CI for S3. For GCS, accept the gap and cover it with a real-GCP integration test in staging. |
| Azurite, fake-gcs-server, MinIO, LocalStack, local KMS | **Not needed.** Floci replaces them all. Delete the backend's `local` KMS adapter (CONTRACT §11). |

## 6. Overlay env: `plugin/env/local.env` (CONTRACT §10 keys, values only)

```dotenv
# ---- AWS (SDK v3 also honours AWS_ENDPOINT_URL[_S3|_KMS|_SES|_SESV2|_SQS|_SECRETS_MANAGER])
AWS_REGION=ap-south-1
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
AWS_ENDPOINT_URL=http://floci:4566
S3_ENDPOINT=http://s3.localhost.floci.io:4566       # browser-reachable too (presigned URLs)
S3_FORCE_PATH_STYLE=true
KMS_ENDPOINT=http://floci:4566
SES_ENDPOINT=http://floci:4566

# ---- Azure (TLS on floci-az; trust its cert)
AZURE_STORAGE_CONNECTION_STRING=DefaultEndpointsProtocol=http;AccountName=devstoreaccount1;AccountKey=<standard Azurite dev key>;BlobEndpoint=http://localhost:4577/devstoreaccount1;QueueEndpoint=http://localhost:4577/devstoreaccount1-queue;
AZURE_KEYVAULT_URL=https://floci-az:4577/devstoreaccount1-keyvault
AZURE_COMMUNICATION_CONNECTION_STRING=endpoint=https://floci-az:4577/;accesskey=ZmFrZQ==
AZURE_SERVICEBUS_CONNECTION_STRING=Endpoint=sb://floci-az:5673/;SharedAccessKeyName=RootManageSharedAccessKey;SharedAccessKey=ZmFrZQ==   # ⚠️ verify format
AZURE_TENANT_ID=00000000-0000-0000-0000-000000000002
AZURE_CLIENT_ID=11111111-1111-1111-1111-111111111111
AZURE_CLIENT_SECRET=floci-az-dev-secret
AZURE_AUTHORITY_HOST=https://floci-az:4577          # EnvironmentCredential → Floci Entra
NODE_EXTRA_CA_CERTS=/plugin-certs/floci-az.pem       # fetched from /_floci/tls-cert (or the gateway CA)

# ---- GCP
GOOGLE_CLOUD_PROJECT=velvet-local
STORAGE_EMULATOR_HOST=http://localhost.floci.io:4588
SECRET_MANAGER_EMULATOR_HOST=floci-gcp:4588
PUBSUB_EMULATOR_HOST=floci-gcp:4588
GCP_KMS_ENDPOINT=http://floci-gcp:4588
GCP_TASKS_ENDPOINT=http://floci-gcp:4588            # (or cloud-tasks-emulator) — add key to §10 if Tasks used
GOOGLE_APPLICATION_CREDENTIALS=/plugin-certs/gcp-fake-sa.json  # dummy SA key; token_uri → plugin google-oauth emulator
```

The Azure SAS URLs inherit the connection string's `BlobEndpoint`, so that host must resolve from both the browser and the backend container. `localhost:4577` works only when the backend runs on the host. When the backend runs in a container, give `floci-az` a network alias (e.g. `az.localhost.floci.io`) and use that host in `BlobEndpoint`. ⚠️ Check that floci-az ignores an unknown Host header and routes path-style.

## 7. Adapter changes in `backend/`: no mock code, only standard config plumbing

**AWS (`@aws-sdk/client-s3|kms|sesv2`).** Pass `endpoint: cfg.S3_ENDPOINT ?? undefined` (likewise `KMS_ENDPOINT` and `SES_ENDPOINT`) and `forcePathStyle: cfg.S3_FORCE_PATH_STYLE === 'true'`. Credentials come from the default provider chain (env). The presigner (`@aws-sdk/s3-request-presigner`) uses the same client, so presigned URLs carry the `S3_ENDPOINT` host. No TLS changes are needed.

**Azure.**
- **Blob.** `BlobServiceClient.fromConnectionString(AZURE_STORAGE_CONNECTION_STRING)` already works. For a user delegation SAS you need an AAD-authenticated client, `new BlobServiceClient(url, credential)`, so derive the URL from config (the BlobEndpoint) rather than hard-coding `https://{acct}.blob.core.windows.net`.
- **Key Vault.** `new KeyClient(AZURE_KEYVAULT_URL, new DefaultAzureCredential())` and `CryptographyClient`. Node's bearer-token policy **refuses non-https URLs**, so run Floci-az with TLS plus `NODE_EXTRA_CA_CERTS` instead of adding a ForceHttp policy, which would be mock code. Set `disableChallengeResourceVerification: !AZURE_KEYVAULT_URL.endsWith('.vault.azure.net')` ⚠️, or avoid that flag entirely by using transparent mode (§8).
- **Email.** `new EmailClient(AZURE_COMMUNICATION_CONNECTION_STRING)`.
- **Service Bus.** Use the connection string. ⚠️ Verify that the Floci AMQP port works with `@azure/service-bus`; `sb://` implies TLS on 5671.

**GCP.**
- **GCS.** `new Storage()` picks up `STORAGE_EMULATOR_HOST` automatically and skips auth.
- **Signed URLs.** `getSignedUrl({version:'v4'})` signs locally with the fake SA key in `GOOGLE_APPLICATION_CREDENTIALS`. Floci does not verify the signature.
- **Secret Manager and Pub/Sub.** Their `*_EMULATOR_HOST` variables are honoured by the client libraries.
- **Cloud KMS and Cloud Tasks.** These have **no** emulator variable. The adapter builds the client from `GCP_KMS_ENDPOINT` when it is set: `{ servicePath: host, port, sslCreds: url.protocol==='http:' ? grpc.credentials.createInsecure() : undefined }`. This is a branch on URL scheme, not a mock flag.
- **Auth for KMS and Tasks.** These clients still load ADC, so provide the dummy SA JSON. Its `token_uri` points at the plugin's Google OAuth emulator.

## 8. Transparent mode: real hostnames behind `plugin/gateway` (Caddy + CoreDNS + local CA)

**Feasibility.** Mostly yes. Floci's own TLS will not sign public names, so the **gateway** must terminate TLS with the plugin CA and reverse-proxy over plain HTTP or h2c to the emulators. Backend containers get `dns: [coredns]` and `NODE_EXTRA_CA_CERTS=/plugin/ca.pem`. Every §10 key stays at its production default (unset).

| Real hostname | Route | Confidence |
|---|---|---|
| `s3.ap-south-1.amazonaws.com` (path-style) | → `floci:4566`. Floci routes by SigV4 scope and target like LocalStack. | ✅ path-style · ⚠️ verify Host is accepted |
| `{bucket}.s3.ap-south-1.amazonaws.com` (SDK v3 default: virtual-host) | Caddy rewrites the path to `/{labels.4}{uri}` and sets Host to `floci:4566`. Alternative: try `floci.dns.extra-suffixes` / `FLOCI_DNS_EXTRA_SUFFIXES=s3.ap-south-1.amazonaws.com` so Floci parses the bucket itself. The certificate needs `*.s3.ap-south-1.amazonaws.com`. SigV4 still matches because validation is off by default. | ⚠️ |
| `kms.ap-south-1.amazonaws.com`, `email.ap-south-1.amazonaws.com`, `sqs.*`, `secretsmanager.*`, `ssm.*`, `sns.*`, `scheduler.*` | → `floci:4566` | ⚠️ high (same edge port, target from header or path) |
| `{account}.blob.core.windows.net` | → `floci-az:4577`, keeping the Host header (documented host-style routing) | ✅ |
| `{vault}.vault.azure.net` | → `floci-az:4577`, keeping Host (documented for TLS on :443). Challenge verification then passes unmodified. | ✅ |
| `{resource}.communication.azure.com` | → `floci-az:4577` | ⚠️ |
| `{ns}.servicebus.windows.net` (AMQP 5671) | Caddy L4 or CoreDNS to the Floci-az Artemis | ⚠️ low; use overlay mode |
| `login.microsoftonline.com` | → `floci-az:4577` (Entra `/{tenant}/oauth2/v2.0/token`); set `FLOCI_AZ_SERVICES_ENTRA_ISSUER` | ⚠️ (instance discovery) |
| `storage.googleapis.com` | → `floci-gcp:4588` (same `/storage/v1/b/...`, `/upload/...` and XML `/{bucket}/{obj}` paths) | ✅ paths match · ⚠️ Host |
| `cloudkms.googleapis.com`, `secretmanager.googleapis.com`, `pubsub.googleapis.com`, `cloudtasks.googleapis.com` (gRPC over TLS :443) | Caddy `reverse_proxy h2c://floci-gcp:4588` | ⚠️ needs a gRPC spike |
| `oauth2.googleapis.com` | → plugin google-oauth emulator (already in §11), so ADC token minting works with a dummy SA | ✅ (plugin-owned) |

The gateway certificate must cover the wildcards `*.s3.ap-south-1.amazonaws.com`, `*.blob.core.windows.net`, `*.vault.azure.net` and `*.communication.azure.com`. **Dotted bucket names break wildcard TLS**, so keep Velvet Pitch bucket names dot-free. Presigned and SAS URLs in transparent mode point at real hostnames, so the **host browser** also needs the CoreDNS resolver and the trusted CA. That makes overlay mode the better default for UI work; reserve transparent mode for e2e and CI.

## 9. Spike checklist (to verify before committing)
1. Docker alias versus public DNS for `s3.localhost.floci.io` and `localhost.floci.io`.
2. Node `@azure/keyvault-keys` and `@azure/identity` against floci-az with TLS.
3. `@azure/service-bus` over AMQP.
4. Node KMS and Tasks clients over insecure gRPC.
5. Caddy virtual-host rewrite to Floci S3.
6. GCP gRPC via Caddy h2c.
7. floci-az and floci-gcp health and seed.

## Sources
- https://github.com/floci-io/floci · https://raw.githubusercontent.com/floci-io/floci/main/README.md · https://github.com/floci-io/floci/releases
- https://floci.io/floci/configuration/tls/ · https://floci.io/floci/configuration/initialization-hooks/ · https://floci.io/floci/configuration/endpoints/
- https://floci.io/floci/services/s3/ · https://floci.io/floci/services/ses/
- https://github.com/floci-io/floci-az · https://raw.githubusercontent.com/floci-io/floci-az/main/README.md · https://floci.io/floci-az/services/
- https://floci.io/floci-az/services/blob/ · https://floci.io/floci-az/services/key-vault/ · https://floci.io/floci-az/services/email/ · https://floci.io/floci-az/services/entra/
- https://github.com/floci-io/floci-gcp · https://raw.githubusercontent.com/floci-io/floci-gcp/main/README.md · https://floci.io/floci-gcp/services/
- https://floci.io/floci-gcp/services/gcs/ · https://floci.io/floci-gcp/services/kms/ · https://floci.io/floci-gcp/services/cloud-tasks/
- https://quarkus.io/blog/quarkus-insights-256-what-is-floci/ · https://docs.aws.amazon.com/AmazonS3/latest/userguide/VirtualHosting.html
