# plugin/cloud — local AWS, Azure and GCP

The Floci emulators plus Mailpit. They stand in for the three clouds so the backend runs its **real** `aws | azure | gcp` adapters, unchanged (CONTRACT §10, §11). Design: `docs/research/12-floci.md`.

## Layout

| Path | What |
|---|---|
| `compose.fragment.yml` | Services: `floci-aws`, `floci-az` (+ `floci-az-artemis`), `floci-gcp`, `mailpit`, `cloud-seed`, `az-mail-forwarder`. Pull it in with `include:` from `plugin/compose.plugin.yml`. Relative paths resolve from `plugin/cloud/`. |
| `init/aws/ready.d/01-velvet.sh` | Floci AWS ready hook. Creates buckets `velvet-media` and `velvet-kyc` with CORS, KMS keys `alias/velvet-pii` and `alias/velvet-kyc`, the SES identities `no-reply@velvet.local` and `velvet.local`, and Secrets Manager placeholders under `velvet/local/*`. Idempotent. |
| `seed/` | One-shot Node 24 seeder for Azure (containers `media` and `kyc`, Key Vault key `velvet-kek`) and GCP (buckets `velvet-media` and `velvet-kyc`, key ring `velvet`, crypto key `kyc-kek` in `asia-south1`). Idempotent; reruns are safe. |
| `forwarder/` | Polls floci-az `GET /emailMessages` and relays each captured ACS email to Mailpit over SMTP. |
| `scripts/gen-certs.sh` | Local CA (`plugin/shared/ca/`) plus the floci-az TLS certificate (`certs/`). See `certs/README.md`. |
| `env/{aws,azure,gcp}.env` | Backend config overlay for each cloud: `CLOUD_PROVIDER` plus every §10 cloud key. |
| `../shared/gcp-dummy-sa.json` | Dummy service-account key, not committed: create it with `node plugin/shared/make-gcp-dummy-sa.mjs`. Its `token_uri` is `http://social-google.plugin.local/token` (the plugin's Google OAuth emulator). |

## Run

1. `plugin/cloud/scripts/gen-certs.sh` (once).
2. Pick a cloud by giving the backend one env file, plus `plugin/env/local.env` for the non-cloud keys:
   - AWS: `env_file: [plugin/cloud/env/aws.env]`
   - Azure: `env_file: [plugin/cloud/env/azure.env]`
   - GCP: `env_file: [plugin/cloud/env/gcp.env]`
3. Mount `plugin/shared` at `/plugin/shared:ro` in the backend container. `NODE_EXTRA_CA_CERTS` and `GOOGLE_APPLICATION_CREDENTIALS` point there.
4. `docker compose -f docker-compose.yml -f plugin/compose.plugin.yml up`

All three emulators run regardless of which cloud you pick, so you can switch clouds by changing only the env file.

| Cloud | Buckets (public / private) | `KMS_KEY_ID` | Email |
|---|---|---|---|
| aws | `velvet-media` / `velvet-kyc` | `alias/velvet-pii` | SES → Floci SMTP relay → Mailpit |
| azure | `media` / `kyc` | `velvet-kek` (resolved against `AZURE_KEYVAULT_URL`) | ACS → captured by floci-az → `az-mail-forwarder` → Mailpit |
| gcp | `velvet-media` / `velvet-kyc` | `projects/velvet-local/locations/asia-south1/keyRings/velvet/cryptoKeys/kyc-kek` | SMTP → Mailpit (GCP has no mail service) |

## Ports and consoles

| Service | Host port | Console |
|---|---|---|
| floci-aws | 4566 | http://localhost:4566/_floci/ui · init state at `/_floci/init` · SES capture at `/_aws/ses` |
| floci-az | 4577 (TLS) | https://localhost:4577/_floci/ui · captured mail at `/emailMessages` |
| floci-az-artemis (Service Bus AMQP) | 5673 | — |
| floci-gcp | 4588 (HTTP/2, gRPC + REST) | http://localhost:4588/_floci/ui |
| mailpit | 1025 SMTP, 8025 UI | http://localhost:8025 |

## Hostnames

- `s3.localhost.floci.io`, `az.localhost.floci.io` and `localhost.floci.io` are Docker network aliases of the emulators. On the host they resolve through public DNS to `127.0.0.1`, so presigned, SAS and signed URLs work from both the backend container and the browser.
- The Android emulator cannot use `*.localhost.floci.io`, because there they resolve to the device itself. Either use `adb reverse tcp:4566 tcp:4566` (and likewise for 4577 and 4588), or use the transparent gateway.

## Reset

- AWS / GCP: `curl -X POST http://localhost:4566/_floci/state/reset` (or port 4588), then rerun the hook or seed.
- Everything: `docker compose ... down -v`, which removes the `floci-*-data` and `mailpit-data` volumes.

## Limitations

- **GCP Cloud Tasks are stored but never dispatched.** `RunTask` only increments `dispatchCount`. Anything that depends on Tasks hitting HTTP targets needs a dispatcher.
- **Azure Communication Email only captures messages.** floci-az never delivers them. `az-mail-forwarder` relays them to Mailpit; delivery status in ACS stays at whatever Floci reports.
- GCS V4 signed URLs: Floci checks expiry only, not the signature. S3 SigV4 validation is off by default; set `FLOCI_SERVICES_S3_ENFORCE_AUTH=true` for CI.
- Azure user delegation keys stop working when floci-az restarts. Key Vault key material is stored in plaintext.
- `floci-az` and `floci-gcp` default to `latest`. Pin them with `FLOCI_AZ_TAG` and `FLOCI_GCP_TAG` once a version has been validated. `floci-aws` is pinned to `2.5.0-compat`.
- The env names for floci-az TLS certificate paths and the Service Bus Artemis sidecar follow the AWS Floci naming pattern. Confirm them in the spike (research §9).
- No SQS, SNS or Pub/Sub resources are seeded, because the backend queues on Valkey (BullMQ).
