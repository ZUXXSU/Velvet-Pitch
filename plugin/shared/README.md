# @velvet-plugin/shared

Runtime shared by the Velvet Pitch local emulators (`messaging`, `push`, `kyc`, and any other `@velvet-plugin/*` service that opts in). Local/test only: `createPluginServer` exits with code 78 unless `APP_ENV` is `local` or `test`.

| Module | Exports |
|---|---|
| `server` | `createPluginServer({ service, defaultPort, scenarios, routes, passthrough, log })`, `startPluginServer(server, state)`, `queryOrBody(req)` |
| `admin` | `/__admin/health`, `/healthz`, `POST /__admin/reset`, `GET/POST /__admin/snapshot`, `POST /__admin/restore`, `GET /__admin/scenarios`, `POST/DELETE /__admin/scenario`, `GET/DELETE /__admin/requests`, SSE `GET /__admin/events`, `GET/POST /__admin/clock` |
| `scenarios` | `ScenarioRegistry` (global or per-target faults, optional `times`), common ids `latency_ms`, `auth_invalid`, `rate_limited`, `unavailable` |
| `events` | `EventHub` – in-process emitter, SSE fan-out, fire-and-forget `POST ${PLUGIN_CONSOLE_URL}/ingest` (secrets redacted) |
| `request-log` | `RequestLog` ring buffer fed by Fastify hooks |
| `host-router` | `createHostRouter(routes)` – overlay mode by path prefix, transparent mode by `X-Plugin-Upstream` / `Host` |
| `crypto` | `hmacHex`, `hmacBase64`, `safeEqual`, `verifyHmacHex`, `randomHex`, `randomId`, `randomDigits`, `uuid`, base64url helpers |
| `clock` | `VirtualClock` / `clock` (advance, set, freeze), `sleep`, `parseDuration` |
| `google-token` | `GoogleTokenIssuer` (RFC 7523 JWT-bearer grant → `ya29.local-…`), `registerGoogleTokenRoute`, `signRs256`, `decodeJwt`, `loadServiceAccount` |
| `ui` / `ui-routes` | Velvet CSS kit (`velvetCss`, `layout`, `card`, `pill`, `badge`, `otpChip`, …) and `/ui/scenario` form handlers |
| `text` / `webhook` | `extractOtp`, `toE164`, `renderTemplate`, `bearer`; `deliverWebhook` with retries |

## Environment

| Var | Meaning |
|---|---|
| `APP_ENV` | must be `local` or `test` |
| `PORT`, `HOST` | listen address (default service port, `0.0.0.0`) |
| `PUBLIC_URL` | browser-facing origin used in generated links |
| `PLUGIN_STRICT` | `1` = credentials must match the configured allow-lists, JWT assertions must be signed |
| `PLUGIN_CONSOLE_URL` | Velvet Pitch Local Console base (events go to `/ingest`) |
| `GOOGLE_SA_KEY_FILE(S)` | service-account JSON files trusted by the JWT-bearer grant in strict mode |
| `LOG_LEVEL`, `LOG_REQUESTS` | Fastify logging |

`gcp-dummy-sa.json` is the throwaway service account (owned by `plugin/cloud`) the backend uses locally as `FCM_CREDENTIALS`; `push` trusts it by default.

## Build

Consumed through `"@velvet-plugin/shared": "file:../shared"`. Service Dockerfiles build it first with `plugin/` as the build context. `Dockerfile` here builds the library on its own as a base layer check.
