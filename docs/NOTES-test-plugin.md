# Plugin test and fix notes

Scope: `plugin/**`. Node 24, no Docker. `pnpm -C plugin test` builds every package and runs 88 `node:test` cases across 9 files in about 75 s. `pnpm -C plugin typecheck` covers 9 packages plus `plugin/tests`. Both exit 0.

## Result

| Area | Tests | Real contracts covered |
|---|---|---|
| payments (4010/4011) | 16 | Basic auth envelope, order -> checkout pay -> `hex HMAC(order_id\|payment_id)` handler signature, signed `payment.captured` webhook verified with the backend HMAC code, refund idempotency (`X-Refund-Idempotency`), RazorpayX contact -> fund account -> validation -> payout (`X-Payout-Idempotency` required, same body replays, changed body rejected), payout webhooks, payment links and virtual account credit, Cashfree PG order/pay/refund with `x-idempotency-key` and base64 `HMAC(timestamp+body)` webhook, Payouts v2 beneficiary/transfer (409 on duplicate id), Secure ID PAN/GSTIN/bank/DigiLocker magic values, scenarios, virtual clock, redelivery with bad signature, snapshot/restore/reset |
| social (4600-4608) | 18 | Host-header vhost routing, Instagram consent -> code -> short token -> long token -> refresh -> `/me` -> `/me/media` -> insights, Graph error codes (190/460, 100, 2500), hashtag cap (30 unique then #24), Meta `signed_request` deauthorize/deletion (valid and bad signature), Google consent -> token -> RS256 idToken verified against `/oauth2/v3/certs` (also checked with `jose` against the live server), refresh, invalid_grant, revoke, YouTube channels/playlistItems/videos with key and bearer, Analytics reports, quota scenario, snapshot/restore/clock |
| messaging (4700) | 11 | MSG91 WhatsApp bulk and flow, Gupshup WA template and SMS (`format=json`), Meta WA send and 131026, Resend shim to Mailpit, DLR webhooks (Meta `X-Hub-Signature-256`), OTP inbox endpoint, scenarios incl. per-target, strict-mode credential checks, snapshot/restore |
| push (4710) | 9 | JWT-bearer grant with the real `FCM_CREDENTIALS` key, `messages:send` with the exact backend body, token routes (`dead-`, `invalid-`, `quota-`, `unavailable-`, `mismatch-`), schema validation, strict mode |
| kyc (4720) | 9 | Signzy PAN/link/GSTIN/bank/DigiLocker (409 while pending), IDfy sync tasks and async DigiLocker (202, task lookup), HMAC-signed callbacks (v1 and v2), overrides, scenarios, strict mode |
| console (4800) | 10 | Spawned with all five emulators: health board, ingest aliases (202), live SSE, events from all five services, OTP long-poll, all 12 presets apply with zero failed steps, snapshot/restore through every emulator, global reset, UI and path traversal |
| shared / token-router / cloud | 15 | HMAC helpers, text helpers, clock, scenario registry, redaction, Google token router, az-mail-forwarder against a fake ACS and SMTP sink |

Every service that exists as a process (`payments`, `social`, `messaging`, `push`, `kyc`, `console`, `google-token-router`, `cloud-seed`, `az-mail-forwarder`) is tested to exit with code 78 for `APP_ENV=prod` and for an unset `APP_ENV`.

## Bugs found and fixed

1. **social**: 3 tsc errors (duplicate `city`/`state` in the persona literal, `err` of type unknown).
2. **console**: 3 tsc errors (`normalize` import clashed with a local function; renamed the import to `normalizePath`).
3. **payments and social had no `APP_ENV` guard.** Both started under `APP_ENV=prod`. Added the same exit-78 guard as `shared/src/env.ts`. The same guard went into `cloud/seed` and `cloud/forwarder`.
4. **compose**: `cloud-seed` and `az-mail-forwarder` now get `APP_ENV: ${PLUGIN_APP_ENV:-local}` from `env/compose/cloud.override.yml`, otherwise the new guard would stop them.
5. **social restore**: body limit was 1 MB while its own snapshot is about 5 MB, so `POST /__admin/restore` (and so every console snapshot restore) failed with 413. Limit is now 64 MB. The payments admin server went from 5 MB to 64 MB for the same reason.
6. **messaging Gupshup SMS**: the backend sends `format=json` and reads `response.status`; the emulator always answered the plain-text `success | n | id |` form, so an error such as DLT reject (`error | 175 |`) parsed as `{raw}` and looked like success. With `format=json` it now returns `{"response":{"id","phone","details","status"}}` for success and errors; the plain form is unchanged otherwise.
7. **pnpm**: `pnpm-workspace.yaml` held the placeholder `protobufjs: set this to true or false`, which made every `pnpm run` fail with `ERR_PNPM_IGNORED_BUILDS`. Now `protobufjs: false` plus `strictDepBuilds: false`.
8. Added `typecheck` scripts to `cloud/seed` and `cloud/forwarder`, `plugin/tests/tsconfig.json`, and the root scripts `test` and `typecheck`.

## Static validation (no Docker)

- 14 YAML files (compose.plugin.yml, 7 fragments, 6 overrides, root docker-compose.yml) parse. A merge simulation of every `include` (fragment plus override) gives 24 services, 0 missing build contexts, Dockerfiles, volume sources or env_files, 0 host port clashes, 0 unknown `depends_on`, every plugin service has a profile.
- 54 Caddyfile sites, 57 Caddy network aliases and the Corefile `hosts` block agree both ways; every `reverse_proxy` target is a compose service. `caddy` and `coredns` binaries are not installed, so syntax was checked by eye only.
- 15 shell scripts pass `sh -n`. All `COPY` sources in the 12 Dockerfiles exist for their compose build context.
- Comment check: no `//`, `/* */`, `#` or `<!-- -->` comments in plugin code, scripts, YAML, Dockerfiles, Caddyfile, Corefile or env files (shebangs only).

## Not verifiable here

- Floci AWS, Azure and GCP, Mailpit, Caddy and CoreDNS need Docker. `compose include` path resolution (repo-root relative) and `caddy validate` were not run.
- `cloud-seed` can only be checked for its guard and types.
- Real Google JWKS merge in social was disabled (`SOCIAL_GOOGLE_UPSTREAM_JWKS=`) in tests to stay offline.

## Backend changes worth making (not done, out of scope)

- `backend/src/infra/otp/gupshup.otp.ts`: when `postOrThrow` returns `{ raw }` the SMS is treated as sent. Treat a `raw` body starting with `error` as a failure.
- Backend runs at `localhost:8090` on this machine while `plugin/env/*.env` and `compose.env` assume 8080. Override `MESSAGING_DLR_TARGET`, `KYC_CALLBACK_BASE`, `PAYMENTS_BACKEND_WEBHOOK_BASE`, `SOCIAL_BACKEND_WEBHOOK_BASE` and set `SOCIAL_REDIRECT_URIS=http://localhost:8090/*,...`; the default redirect allow-list only has 8080, 3000 and 5173.
- Fastify 5 prints `FSTDEP023` (`disableRequestLogging`) and `FSTDEP022` warnings from every emulator; harmless, fix when moving to Fastify 6.
