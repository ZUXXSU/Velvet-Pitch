# @velvet/velvet-cli

Operator CLI for Velvet Pitch infrastructure. Implements the interface in `infra/contract/outputs.md`.

```bash
pnpm velvet setup                      # interactive: cloud, account, region, envs, domain, email, size, GitHub
pnpm velvet deploy staging             # build+push api + worker (+ kyc-scanner on GCP), migrate, apply, smoke test, CDN purge
pnpm velvet secrets set --env prod     # set/rotate an operator secret (prompt, --file or stdin)
pnpm velvet doctor --dns               # tooling, contract outputs, pending secrets, health, DNS records
pnpm velvet destroy staging            # typed confirmation; stack only (bootstrap kept)
```

Root `package.json` script (owned by backend-core): `"velvet": "pnpm --filter @velvet/velvet-cli exec tsx src/index.ts"`.
The `bin/velvet.mjs` shim runs the same entrypoint through tsx.

## What `setup` does (idempotent)

1. Preflight: node >= 24, pnpm, `tofu` >= 1.10 (or `terraform`, override with `VELVET_TF_BIN`), git, `gh` (logged in), cloud CLI logged in (`aws sts get-caller-identity` / `az account show` / `gcloud auth list` + ADC).
2. Prompts (defaults from `.velvet/config.json` on re-runs; choose "Reuse as-is" to skip them).
3. Writes `.velvet/config.json` (committed, no secrets), `.env.local` (only missing keys), and per env
   `infra/<cloud>/envs/<env>/{bootstrap.tfvars,terraform.tfvars,backend.hcl}`.
4. Bootstrap (`infra/<cloud>/bootstrap`): local state in `.velvet/state/`, apply, then `init -migrate-state` into the
   bucket/container it created (`bootstrap/<env>.tfstate`). Skipped once `bootstrapMigrated` is true (`--rebootstrap` re-applies).
5. Stack init + targeted apply of `module.registry`, `module.secrets`, `module.certs`.
6. Seeds operator secrets (JWT Ed25519 key and Razorpay/RazorpayX webhook secrets generated; others prompted). Payment
   provider secrets are optional: only the providers picked in the Razorpay / Cashfree / both / none prompt are asked for;
   the rest stay `__SET_ME__` and the backend reports that provider unconfigured. Existing non-placeholder values are kept
   unless `--force`.
7. GitHub: environments `staging` (branch `main`) / `prod` (tags `v*`, you as required reviewer) and variables per contract §8.
8. Prints DNS validation records and the webhook URLs to register: `<api_url>/v1/webhooks/razorpay`, `/razorpayx`,
   `/cashfree`, `/cashfree-payouts`.

Non-secret per-env settings written to `terraform.tfvars` include `cashfree_env` (staging `sandbox`, prod `production`) and
`admin_host_enabled` (default `true`: `admin.<domain>` is routed to the api in addition to `/admin`).

`.env.local` only points the app at the root docker-compose Postgres + Valkey with `CLOUD_PROVIDER=local`. Third-party
emulators live in `plugin/` (see `plugin/README.md`); the CLI never builds, deploys or reads anything from `plugin/`.

State and caches: `.velvet/state/` (bootstrap local state before migration) and `.velvet/tf/<cloud>-<kind>-<env>/` (TF_DATA_DIR per env).
Required root `.gitignore` entries (the CLI warns when missing):

```
.env.local
.velvet/state/
.velvet/tf/
infra/*/bootstrap/backend_override.tf
**/.terraform/
```

## Deploy flow (mirrors `.github/workflows/deploy.yml`)

`init` → `apply -target=module.registry` → `docker buildx build --push` of `api` (`backend/Dockerfile.api`, context repo
root; the image bundles the brand + admin static exports via `tools/build-web.mjs`) and `worker` (`linux/arm64` on AWS,
`linux/amd64` on Azure/GCP; GCP also builds `kyc-scanner` from `infra/gcp/scanner`) → `apply -target=module.migrate -var image_tag=<sha>` →
run migrate job (fails the deploy on non-zero exit) → full `apply -var image_tag=<sha>` → wait for services →
`GET <api_url>/v1/health`, `web_url`, `admin_url` (all served by the api) → CDN purge → print DNS records.
