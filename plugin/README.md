# plugin/ — Velvet Pitch local third-party stack

Everything that imitates a third party lives here (CONTRACT §11): cloud (Floci AWS, Azure and GCP), payments (Razorpay, RazorpayX, Cashfree), social (Instagram, Facebook, Google, YouTube), messaging (MSG91, Gupshup, WhatsApp, Resend), push (FCM v1), KYC (Signzy, IDfy), email (Mailpit), the TLS/DNS gateway and the **Velvet Pitch Local Console**. The main project never references this folder. It only reads config values, and this folder supplies them.

This folder is its own pnpm workspace (`plugin/package.json`, `plugin/pnpm-workspace.yaml`). It is **not** part of the root workspace.

## Quickstart

### Overlay mode (default)

The emulators run in Docker. The backend runs on your machine and points its §10 base URLs at `localhost:<port>`.

```sh
sh plugin/scripts/up.sh
set -a; . plugin/env/local.env; set +a
export NODE_EXTRA_CA_CERTS="$PWD/plugin/shared/ca/ca.pem"
pnpm --filter @velvet/backend dev
open http://localhost:4800
```

- `up.sh` generates the local CA the first time it runs (`plugin/shared/ca/`, via `plugin/cloud/scripts/gen-certs.sh`). It then starts the `cloud-emu` and `mocks` profiles and waits for the console.
- `plugin/env/local.env` sets every §10/§13 key plus test credentials that match the emulators' defaults. Later env files win, so load it after your root `.env`.
- Inside `local.env`, `NODE_EXTRA_CA_CERTS` and `GOOGLE_APPLICATION_CREDENTIALS` are relative to `backend/` (the working directory of `pnpm --filter`). Node reads `NODE_EXTRA_CA_CERTS` only at process start, so export it in the shell as shown above.

To run the backend in a container instead:

```sh
sh plugin/scripts/up.sh --app --cloud aws
```

This uses `plugin/env/local.docker.env`, which has the same keys as `local.env` but container hostnames. Regenerate it after editing `local.env`: `sh plugin/scripts/gen-docker-env.sh`. Browser-facing URLs (checkout scripts, OAuth consent pages, `PUBLIC_*`) stay on `localhost` in both files.

### Transparent mode (optional)

Base URLs stay at their production defaults. Real hostnames resolve to the gateway (Caddy + CoreDNS), which presents certificates signed by the plugin CA and routes each request to the right emulator.

```sh
sh plugin/scripts/up.sh full --app --transparent
```

- The backend container gets `plugin/env/transparent.env`, which holds only credentials, the CA and app plumbing.
- It joins the `transparent` network, where Docker DNS resolves every gateway hostname (for example `api.razorpay.com` or `velvet-media.s3.ap-south-1.amazonaws.com`) to Caddy.
- Emulators are not on that network, so `plugin/social` can still fetch Google's real JWKS.
- `NODE_EXTRA_CA_CERTS=/plugin/shared/ca/ca.pem` makes Node trust the gateway. Caddy signs leaf certificates directly with the shared plugin root (`sign_with_root`), so the same `ca.pem` covers floci-az and the gateway.
- `ca-export.sh` copies Caddy's view of the root to `plugin/shared/ca/gateway-root.pem` and rebuilds `bundle.pem`.

**Host clients** (a backend on the host, browsers, the iOS simulator) need DNS too. Use `sh plugin/gateway/scripts/macos-resolver.sh install` (per-domain `/etc/resolver` files pointing at CoreDNS on `127.0.0.1:53`), or `install hosts` (an `/etc/hosts` block). This hijacks those domains for the whole Mac, so run `macos-resolver.sh remove` when you are done. Browsers also need the CA trusted: `mkcert -install` (gen-ca does this when mkcert is present), or `security add-trusted-cert -d -r trustRoot -k ~/Library/Keychains/login.keychain-db plugin/shared/ca/ca.pem`.

Use overlay mode for day-to-day UI and device work. Use transparent mode for e2e runs and to prove the production defaults work.

## Profiles

| Profile | Services |
|---|---|
| *(none)* / `core` | postgres, valkey (root `docker-compose.yml`, always on) |
| `cloud-emu` | floci-aws, floci-az, floci-az-artemis, floci-gcp, cloud-seed, az-mail-forwarder, mailpit, ca-init |
| `mocks` | payments, social, messaging, push, kyc, google-token-router, mailpit, console |
| `gateway` | ca-init, caddy, coredns |
| `obs` | glitchtip, glitchtip-worker, glitchtip-migrate, glitchtip-postgres |
| `full` | cloud-emu + mocks + gateway |
| `app` | backend container (`backend/Dockerfile.api`) with the plugin env overlay |

Raw compose (from the repo root): `docker compose -f docker-compose.yml -f plugin/compose.plugin.yml --env-file plugin/env/compose.env --profile mocks up -d`. Every path in `compose.plugin.yml` is relative to the repo root, so always pass the root file first, or `--project-directory .`. `include` with override lists needs Docker Compose **2.24+**.

How the compose files fit together:
- `compose.plugin.yml` includes each `plugin/*/compose.fragment.yml` together with an override from `plugin/env/compose/*.override.yml`. Each include sets `project_directory` to the fragment's own folder, so relative build contexts, volumes and `env_file` paths inside a fragment resolve against that folder. The overrides assign profiles and wire the console, Mailpit and backend webhook URLs.
- `plugin/env/compose.env` holds compose interpolation values.
- `compose.app.env` points webhooks at the `backend` container.
- `compose.transparent.env` switches the backend env files.

## Ports

| Port | Service | UI |
|---|---|---|
| 5432 / 6379 | postgres / valkey | — |
| 4010 / 4011 | payments API / admin | http://localhost:4011 |
| 4600 | social admin | http://localhost:4600 |
| 4601–4608 | social vhosts: www.instagram.com, api.instagram.com, graph.instagram.com, graph.facebook.com, accounts.google.com, oauth2.googleapis.com, www.googleapis.com, youtubeanalytics.googleapis.com | — |
| 4609 | google-token-router (`GOOGLE_TOKEN_URL`) | `/healthz` |
| 4700 | messaging (MSG91, Gupshup, WhatsApp, Resend) | http://localhost:4700 (SMS/WA inbox) |
| 4710 | push (FCM v1 + JWT-bearer token) | http://localhost:4710 (notification inbox) |
| 4720 | kyc (Signzy, IDfy) | http://localhost:4720 |
| 4800 | Velvet Pitch Local Console | http://localhost:4800 |
| 1025 / 8025 | Mailpit SMTP / UI | http://localhost:8025 |
| 4566 / 4577 / 4588 | Floci AWS / Azure (TLS) / GCP | `/_floci/ui` |
| 8030 | GlitchTip (obs) | http://localhost:8030 |
| 443, 53 | Caddy, CoreDNS (gateway, bound to 127.0.0.1) | — |
| 8080 | backend (app profile or host) | — |

`GOOGLE_REVOKE_URL` points straight at social (4606, `/revoke`). `GOOGLE_OIDC_ISSUER` stays unset (the production default `https://accounts.google.com` matches the issuer social mints), and `GOOGLE_JWKS_URL` points at social 4607 (`/oauth2/v3/certs`).

`GOOGLE_TOKEN_URL` serves two grant types: service-account JWT-bearer grants (FCM) and OAuth code or refresh grants (YouTube connect). The router on 4609 sends `jwt-bearer` grants to push and everything else to social. In transparent mode the gateway routes `oauth2.googleapis.com/token` to the same router.

## Velvet Pitch Local Console (:4800)

- **Timeline.** Every emulator POSTs events to `/ingest` (also accepted at `/events`), and Mailpit webhooks arrive at `/ingest/mailpit`. The UI streams them live over SSE (`GET /events`) and can filter by service, phone, email, path or request id.
- **OTP.** Shows the latest OTP per phone or email, with a copy button. Tests can use `GET /api/otp/latest?to=91…&wait=5s`.
- **Emulators.** One tab per emulator: health, inspector link, embedded inspector, per-service traffic and reset.
- **Scenarios.** Presets live in `console/presets.json`. The tab also lists each emulator's live scenario definitions so you can toggle them, and has a virtual clock control.
- **Snapshots.** Snapshot every emulator's state to `/data/snapshots/*.json`. You can restore, download or import them.
- **Health.** A board with every emulator's health endpoint.

Global reset: `sh plugin/scripts/reset.sh`, the ↺ button, or `POST /api/reset`. Emulator endpoints can be overridden with `CONSOLE_<ID>_URL`, `CONSOLE_<ID>_ADMIN_URL`, `CONSOLE_<ID>_PUBLIC_URL`, or `CONSOLE_EMULATORS` (a JSON patch list).

## Choosing a cloud

`CLOUD_PROVIDER=aws` is the default in both overlay files. All three Floci emulators always run, so switching only changes env values:

- Backend in a container: `sh plugin/scripts/up.sh --app --cloud azure` (or `gcp`). This layers `plugin/cloud/env/<cloud>.env` over `local.docker.env`.
- Backend on the host: load `plugin/cloud/env/<cloud>.env` after `local.env`. Those files use container hostnames (`floci-az`, `floci-gcp`, `mailpit`), so either add `127.0.0.1 floci-aws floci-az floci-gcp mailpit` to `/etc/hosts`, or copy the cloud keys from `local.env`, which already holds `localhost` equivalents for Azure (`https://localhost:4577`) and GCP (`localhost:4588`).

## Devices

| Client | Overlay mode | Transparent mode |
|---|---|---|
| Android emulator | `sh plugin/gateway/scripts/adb-reverse.sh`, then use `http://localhost:8080` as `API_BASE_URL`; every plugin port is reversed | `adb-reverse.sh --gateway`, start the AVD with `-dns-server 127.0.0.1`, then `sh plugin/gateway/scripts/android-trust-ca.sh` (Google APIs image; API ≤ 33 needs `-writable-system`; API 34+ injects into the APEX store for the current boot) |
| iOS simulator | `localhost` works as-is | `sh plugin/gateway/scripts/ios-sim-trust-ca.sh [--all]` + `macos-resolver.sh install` |
| Physical device | USB + `adb-reverse.sh`, or the LAN IP of the host | not recommended |

The Flutter app talks only to the backend. Checkout script URLs come from `GET /v1/payments/config`, and native Google Sign-In stays real: social serves a union JWKS that holds both local and real Google keys. Devices therefore rarely need transparent mode.

## Scripts

| Script | What |
|---|---|
| `scripts/up.sh [profiles] [--app] [--transparent] [--cloud aws\|azure\|gcp] [--build]` | start; writes `env/.active` |
| `scripts/down.sh [--volumes]` | stop every profile |
| `scripts/reset.sh [--hard] [--keep-events]` | reset all emulators through the console (falls back to direct admin calls) or recreate volumes |
| `scripts/gen-ca.sh [--force] [--no-trust] [--openssl]` | create `plugin/shared/ca/` via `cloud/scripts/gen-certs.sh`, plus `bundle.pem` and `<hash>.0` |
| `scripts/doctor.sh` | tools, CA, emulator health, overlay base URLs, gateway DNS/TLS, adb |
| `pnpm -C plugin test` | build every package, then run `plugin/tests/*.test.ts` with `node --test` (every emulator is spawned on random ports, no Docker needed) |
| `pnpm -C plugin typecheck` | `tsc` for every package and for `plugin/tests` |
| `scripts/gen-docker-env.sh` | regenerate `env/local.docker.env` from `env/local.env` |
| `gateway/scripts/ca-export.sh` | copy Caddy's root to `shared/ca/gateway-root.pem` |
| `gateway/scripts/adb-reverse.sh`, `android-trust-ca.sh`, `ios-sim-trust-ca.sh`, `macos-resolver.sh` | device and host setup |

`pnpm -C plugin up | down | reset | doctor | gen-ca` wraps the same scripts.

## Troubleshooting

- **`include` / override errors.** Upgrade Docker Compose to 2.24 or newer. A missing `plugin/<svc>/compose.fragment.yml` fails the whole stack, so every included fragment must exist.
- **Console shows a service as down.** Run `sh plugin/scripts/doctor.sh`, then `docker compose ... logs <service>`. Services refuse to boot unless `APP_ENV` is `local` or `test` (the fragments set `PLUGIN_APP_ENV`).
- **`UNABLE_TO_VERIFY_LEAF_SIGNATURE` / `self-signed certificate`.** `NODE_EXTRA_CA_CERTS` was not set before Node started, or the CA was regenerated after the containers started. Run `gen-ca.sh`, then `down.sh && up.sh`.
- **Port 53 already in use.** Set `VELVET_DNS_PORT=5354` in `plugin/env/compose.env` and install the resolver with the same `VELVET_DNS_PORT` (the Android emulator's `-dns-server` needs port 53).
- **Webhooks do not reach the backend.** On the host, the emulators call `http://host.docker.internal:8080/v1/webhooks/*`. With `--app` they call `http://backend:8080`. Check `MESSAGING_DLR_TARGET`, `KYC_CALLBACK_BASE`, `PAYMENTS_BACKEND_WEBHOOK_BASE` and `SOCIAL_BACKEND_WEBHOOK_BASE` in `env/compose.env`.
- **Google sites break after transparent mode.** The resolver files still point at CoreDNS: run `sh plugin/gateway/scripts/macos-resolver.sh remove`.
- **S3 presigned URLs fail in the browser in transparent mode.** They carry real hostnames, so the browser needs the resolver and the trusted CA. Prefer overlay mode for UI work.
- **GlitchTip image tag.** Pin `GLITCHTIP_TAG` in `env/compose.env` to a release you have validated.
