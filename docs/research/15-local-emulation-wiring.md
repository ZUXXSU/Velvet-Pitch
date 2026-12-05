> Historical note (written before the Velvet Pitch rename/test phase) — see [../STATUS.md](../STATUS.md).

# 15 — Local emulation wiring: messaging, push, Google OIDC, email, Sentry and the `plugin/` overall design (researched 2026-11-24)

> Scope: design the "floci-like" local environment so that every third-party dependency of Velvet Pitch runs locally.
> **Binding constraint (CONTRACT §11):** every emulator lives only in the repo-root `plugin/` folder. The main project (backend, frontend, Flutter, infra, packages) contains **no mock code, mock flags or mock-only config keys**. There is no `INTEGRATIONS_MODE` and no `if (mock)`. The plugin supplies **values only**, through `plugin/env/local.env` (overlay mode) or `plugin/gateway` (transparent mode).
> Siblings: `11-razorpay-clone.md` (payments, :4010), `14-social-mocks.md` (social + Google OAuth, :4600), floci (cloud). Those docs still mention `INTEGRATIONS_MODE` / `mocks/`. **This doc supersedes that wording (§11 wins).**
> Tags: **[V]** verified in the cited source today · **[I]** inferred or from memory, so verify before you build on it.

---

## 0. TL;DR

| Dependency | Off-the-shelf local option | Verdict |
|---|---|---|
| MSG91 OTP/SMS/WhatsApp, Gupshup SMS + WhatsApp, Meta WhatsApp Cloud API | Nothing maintained for MSG91 or Gupshup. `mjarkk/whatsapp-dev` (a Maildev-style tool for the WhatsApp Cloud API: text only, no status webhooks, tiny project) [V] | **Build `plugin/messaging`** (Fastify) with an SMS/WhatsApp **inbox UI** |
| FCM HTTP v1 | The Firebase Emulator Suite **has no FCM emulator** (its port list has no Messaging) [V]. `firebase-admin` hardcodes `FCM_SEND_HOST = 'fcm.googleapis.com'` and always uses `https://` with no emulator env var [V] | **Build `plugin/push`**. The backend push adapter must honour `FCM_API_BASE` (see §2.3) |
| Google Sign-In idToken | navikt `mock-oauth2-server` (issuer = `http://host/{issuerId}`, so it cannot claim `iss=https://accounts.google.com` in overlay mode) [V]. Keycloak and Dex are too heavy for this | **Host it in `plugin/social`** (already owns Google OAuth, :4600) and add an **id_token minter + union JWKS** |
| Email | **Mailpit**: SMTP + REST API + `/api/v1/send` HTTP send API + webhooks + chaos + relay + POP3 [V]. `resend-node` honours `RESEND_BASE_URL` [V] | Mailpit plus a tiny Resend→Mailpit shim in `plugin/messaging`. SES goes to the floci/LocalStack SES endpoint |
| Sentry | Self-hosted Sentry is too heavy. **Spotlight** (`npx @spotlightjs/spotlight`, UI + MCP) [V]. **GlitchTip** (Sentry-protocol compatible, all-in-one ≈256 MB) [V] | Default: leave `SENTRY_DSN` empty. Optional `obs` profile with GlitchTip, where the DSN is only a value, which fits §11 |
| Shared UI | — | **`plugin/console`** ("Velvet Pitch Local Console", :4800) aggregates every emulator's traffic |

---

## 1. Messaging — `plugin/messaging` (MSG91 + Gupshup + WhatsApp Cloud API + inbox)

### 1.1 Market scan
- **MSG91 / Gupshup:** no public mock server exists. MSG91 ships SDKs only: `sendotp-node` (send/retry/verify) and `@msg91comm/otp` [V] https://github.com/MSG91/sendotp-node.
- **WhatsApp Cloud API:**
  - `ghcr.io/mjarkk/whatsapp-dev`: Go, MIT, web UI, webhook delivery. Limits: text only, templates limited to quick-reply buttons and text headers, no status webhooks, 26 commits [V] https://github.com/mjarkk/whatsapp-dev.
  - `ron96g/whatsapp-bizapi-mock`: image not updated in more than 4 years [V].
  - `whatsapp-business-mock` (npm): its README says it was built 100% by AI [V].
  - None of these covers MSG91 or Gupshup, so **we build our own**. `whatsapp-dev` can serve as optional UI inspiration.

### 1.2 Endpoints the emulator must implement
All of them are served on **one port (4700)**. Each upstream host is routed by **path prefix** in overlay mode and by **Host header** in transparent mode.

| Upstream (prod default) | Method + path | Request essentials | Emulator response / behaviour |
|---|---|---|---|
| **MSG91** `https://control.msg91.com` (`MSG91_API_BASE`) | `POST /api/v5/otp?template_id=&mobile=91XXXXXXXXXX[&otp=&otp_length=&otp_expiry=]` | header `authkey` [V: authkey header, template_id mandatory, mobile has a country code] | `{"type":"success","request_id":"<hex>"}`. Stores the OTP (generated or supplied) and renders the DLT template body into the inbox. [I] Check the exact response shape in the MSG91 panel docs |
| | `GET\|POST /api/v5/otp/verify?mobile=&otp=` | `authkey` | success → `{"type":"success","message":"OTP verified success"}`. Wrong code → `{"type":"error","message":"OTP not match"}`. Expired → error [I] (sources disagree on GET vs POST, so accept both [V]) |
| | `GET /api/v5/otp/retry?mobile=&retrytype=text\|voice` | `authkey` | Re-delivers the message. `voice` shows up in the inbox as a "call" bubble [V retrytype exists] |
| | `POST /api/v5/flow` *(SMS send by Flow/template. **Recommended**, because the backend then owns OTP generation and hashing)* | JSON `{template_id, short_url, recipients:[{mobiles, VAR1…}]}` [I] | `{"type":"success","message":"<request id>"}`. DLR webhook can be enabled (see 1.4) |
| | `POST /api/v5/whatsapp/whatsapp-outbound-message/` (single) and `…/bulk/` [I: bulk path not found in docs] | `Authkey` header. Body `{integrated_number, recipient_number, content_type:"template", template:{name, language, components…}}` [V for the single endpoint fields] | Accepts both. Renders the auth-template "copy code" button in the inbox |
| **Gupshup SMS** `https://enterprise.smsgupshup.com` | `GET\|POST /GatewayAPI/rest?method=SendMessage&userid=&password=&send_to=&msg=&msg_type=TEXT&auth_scheme=plain&v=1.1&format=text` (+ DLT `principalEntityId`, `dltTemplateId`) [V] | numeric `userid` + `password` | Plain text `success \| 91XXXXXXXXXX \| <id> \|` [I format]. A wrong password gives `error \| 105 \| …` |
| **Gupshup WhatsApp** `https://api.gupshup.io` (`GUPSHUP_API_BASE`) | `POST /wa/api/v1/template/msg` | header `apikey`, **form-urlencoded**: `channel=whatsapp, source, src.name, destination, template={"id","params":[]}` (some pages call this field `message`) [V] | `{"status":"submitted","messageId":"<uuid>"}` [V]. Scenario `not_on_whatsapp` → error **1002** in the DLR (the number does not exist on WhatsApp) [V] |
| | `POST /wa/api/v1/msg` (session message) | same | same |
| **Meta WhatsApp Cloud API** `https://graph.facebook.com` | `POST /v{N}/{phone-number-id}/messages` | Bearer. Body `{messaging_product:"whatsapp", to, type:"template", template:{name, language:{code}, components:[{type:"body",parameters:[{type:"text",text:OTP}]},{type:"button",sub_type:"url",index:"0",parameters:[{type:"text",text:OTP}]}]}}` [I from Meta docs] | `{"messaging_product":"whatsapp","contacts":[{"input","wa_id"}],"messages":[{"id":"wamid.…"}]}`. **Ownership:** `graph.facebook.com` belongs to `plugin/social`. Social must **proxy `/*/messages` + `/*/message_templates` to `plugin/messaging`** (overlay mode). In transparent mode the gateway does this path routing itself |

**Contract gaps to raise with the coordinator:**
1. Gupshup SMS and WhatsApp use **two hosts** but §10 has one `GUPSHUP_API_BASE`. Add `GUPSHUP_SMS_API_BASE` (default `https://enterprise.smsgupshup.com`), or have the adapter use enterprise SMS only via the gateway.
2. Direct Meta WhatsApp (doc 07 primary) reuses `FACEBOOK_GRAPH_BASE`. That is fine; the proxying is described above.

### 1.3 Inbox UI (Mailpit for phones)
- `GET /` is a phone list (E.164) with unread counts. `GET /phone/:e164` is a chat-style thread of WhatsApp bubbles (green) and SMS bubbles (grey), with channel, provider, template id, DLT entity/template ids, timestamps and status (`submitted→sent→delivered→read` or `failed`).
- **OTP extraction:** a regex `\b\d{4,8}\b` on the rendered body, or `otp` from the request. The OTP gets a big **copy** button.
- **Test API** (for Flutter `integration_test`, Playwright and Jest e2e):
  - `GET /__admin/messages?to=&since=`
  - `GET /__admin/otp/latest?to=91…` returns `{otp, channel, at}`. It can long-poll with `?wait=5s`.
  - `DELETE /__admin/messages`
  - `POST /__admin/scenario`
- **Live updates:** SSE `GET /__admin/events` feeds the console.
- **Storage:** in memory with an optional SQLite file (`PLUGIN_STATE=sqlite`). Retention is the last 1000 messages.

### 1.4 Scenarios / fault injection
Scenarios are set per phone or globally from the UI or `POST /__admin/scenario`:
- `wa_not_on_whatsapp`: Gupshup 1002, or Meta error 131026. This tests the doc-07 **WhatsApp→SMS fallback**.
- `dlt_template_mismatch`: SMS rejected.
- `auth_invalid`: 401, or an MSG91 `{"type":"error","message":"Authentication failure"}`.
- `rate_limited`: 429.
- `latency_ms`.
- `drop_dlr`: no delivery receipt.
- `delay_delivery`.

**DLR webhooks:** POSTed to `MESSAGING_DLR_TARGET` (plugin-side env), for example `http://host.docker.internal:3000/v1/webhooks/msg91`. Payload shapes mimic each provider.

**Auth checking:** the emulator accepts any key unless `PLUGIN_STRICT=1`. With strict mode on, it requires the keys in `plugin/env/local.env`.

---

## 2. Push — `plugin/push` (fake FCM HTTP v1)

### 2.1 Facts
- The Firebase Local Emulator Suite covers Auth, Functions, Firestore, RTDB, Storage, Hosting, Pub/Sub, Eventarc and others. **Cloud Messaging is not emulated** [V] https://firebase.google.com/docs/emulator-suite/install_and_configure. The Go SDK issue says "no fcm emulator available yet" and suggests writing an HTTP stub [V] https://github.com/firebase/firebase-admin-go/issues/385.
- `firebase-admin-node` has `const FCM_SEND_HOST = 'fcm.googleapis.com'`, path `/v1/projects/${projectId}/messages:send`, and request URL `` `https://${host}${path}` ``. There is no emulator env var [V]:
  - https://raw.githubusercontent.com/firebase/firebase-admin-node/master/src/messaging/messaging.ts
  - https://raw.githubusercontent.com/firebase/firebase-admin-node/master/src/messaging/messaging-api-request-internal.ts

  Java has a `GOOGLE_FCM_HOST` override (PR #803); Node does not [V].
- Tokens: `ServiceAccountCredential` → google-auth-library `JWT`. `fromJSON` **ignores `token_uri`** [V] (https://raw.githubusercontent.com/googleapis/google-auth-library-nodejs/main/src/auth/jwtclient.ts). gtoken posts to `https://oauth2.googleapis.com/token` [I].

### 2.2 Consequence
With `firebase-admin.messaging()` you can reach a local FCM **only in transparent mode**, where the gateway answers `fcm.googleapis.com` and `oauth2.googleapis.com` over TLS, including HTTP/2 because `sendEach` uses http2 by default in newer admin versions [I].

### 2.3 Recommendation (main-project code, production-identical)
The backend `infra/push` adapter calls **FCM HTTP v1 directly**. That is the officially documented REST API, not mock code:
1. Mint a Google OAuth access token with RFC 7523 JWT-bearer. Sign with `jose` using the service-account key from `FCM_CREDENTIALS`, scope `https://www.googleapis.com/auth/firebase.messaging`, and POST to `GOOGLE_TOKEN_URL` (default `https://oauth2.googleapis.com/token`, already in §10). Cache the token for 55 minutes.
2. `POST ${FCM_API_BASE}/v1/projects/${FCM_PROJECT_ID}/messages:send` (default `https://fcm.googleapis.com`).

This makes overlay mode work with values only. If the team prefers `firebase-admin`, keep it and use transparent mode for push.

### 2.4 Emulator endpoints (port 4710)

| Path | Behaviour |
|---|---|
| `POST /token` (form `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=…`) | Decodes the assertion without verifying it (or verifies it against `plugin/push/fake-sa.json` public key when `PLUGIN_STRICT=1`). Returns `{"access_token":"ya29.local-…","expires_in":3599,"token_type":"Bearer"}` |
| `POST /v1/projects/:pid/messages:send` | Validates the v1 schema: exactly one of `token\|topic\|condition`, `notification`/`data` (string values only), `android`/`apns`/`webpush` blocks, `validate_only`. Returns `{"name":"projects/:pid/messages/<id>"}` |
| Error emulation | Token registry: tokens starting with `dead-` give **404 `{"error":{"code":404,"status":"NOT_FOUND","details":[{"@type":"type.googleapis.com/google.firebase.fcm.v1.FcmError","errorCode":"UNREGISTERED"}]}}`**, which tests token cleanup. `invalid-` gives 400 `INVALID_ARGUMENT`. Scenarios: `quota` (429 `QUOTA_EXCEEDED` + `Retry-After`) and `unavailable` (503) |
| Inbox UI `GET /` | Messages grouped by device token. Each one renders as a phone-style notification card (title, body, image, data JSON, collapse key, priority, TTL) |
| Test API | `GET /__admin/messages?token=&topic=`, `DELETE /__admin/messages`, SSE `/__admin/events`, `GET /__admin/health` |
| Optional relay | `PUSH_RELAY_TO_REAL=1` with a dev Firebase SA forwards the call to real FCM so a physical test phone still shows the notification |

**Device side:** the Flutter app keeps real `firebase_messaging` with a **dev Firebase project**. Device token registration is real, and only backend→FCM sends are captured. To exercise flows without a device, register tokens such as `local-device-1` through the normal `/v1` device-registration endpoint.

---

## 3. Google Sign-In — idToken issuing + JWKS

### 3.1 Facts
- Google `OAuth2Client` supports `endpoints` (`oauth2FederatedSignonPemCertsUrl`, `oauth2FederatedSignonJwkCertsUrl`) and `issuers` options. Default issuers are `accounts.google.com` and `https://accounts.google.com`. `verifyIdToken` throws `Invalid issuer` when `iss` is not in `this.issuers` [V] https://raw.githubusercontent.com/googleapis/google-auth-library-nodejs/main/src/auth/oauth2client.ts.
- **mock-oauth2-server** [V] https://github.com/navikt/mock-oauth2-server:
  - Image `ghcr.io/navikt/mock-oauth2-server` (example tag 6.1.1), port 8080.
  - Multi-issuer via `/{issuerId}`, with `/.well-known/openid-configuration` and `/{issuerId}/jwks`.
  - Configured through `JSON_CONFIG` / `JSON_CONFIG_PATH`. `tokenCallbacks.requestMappings` set claims.
  - `interactiveLogin:false` issues the code immediately.
  - **`iss` is derived from the request host.** It therefore cannot claim `https://accounts.google.com` except through the TLS gateway, and only if it honours forwarded headers [I].
- Keycloak and Dex work but are heavyweight and still not Google-shaped (`/o/oauth2/v2/auth`, `oauth2.googleapis.com/token`). Doc 14 already rejected them in favour of `plugin/social`.

### 3.2 Recommendation
**Main project.** The backend verifies Google idTokens with `jose`:
```ts
jwtVerify(token, createRemoteJWKSet(new URL(cfg.GOOGLE_JWKS_URL)), {
  issuer: [cfg.GOOGLE_OIDC_ISSUER, 'accounts.google.com'],
  audience: cfg.GOOGLE_CLIENT_IDS,
})
```
- Defaults: `GOOGLE_JWKS_URL=https://www.googleapis.com/oauth2/v3/certs` and `GOOGLE_OIDC_ISSUER=https://accounts.google.com` (§10 keys).
- Then require `email_verified`.
- Alternative: `new OAuth2Client({ endpoints: { oauth2FederatedSignonJwkCertsUrl: … }, issuers: […] })`.

**Plugin.** `plugin/social` (:4600 admin, vhosts 4605 accounts.google.com / 4606 oauth2.googleapis.com / 4607 www.googleapis.com, doc 14) adds:
- `:4605 /.well-known/openid-configuration` and `:4607 /oauth2/v3/certs` (+ `/oauth2/v1/certs` PEM). The certs endpoint is a **union JWKS**: the local RS256 key plus Google's real keys, fetched and cached when online.
- `POST /__admin/google/id-token {sub,email,name,picture,aud}`, which mints `iss=https://accounts.google.com`, a 1 h `exp` and `email_verified:true`.
- `/o/oauth2/v2/auth` consent (already in doc 14), which also returns an `id_token` for the web code flow.

**Why the union JWKS helps:**
- **Minted tokens** (e2e, Postman, console "Sign in as persona") verify.
- **Real Google tokens** from the Flutter app (native `google_sign_in`, which goes through Play Services and cannot be redirected) and from the web GSI button still verify, as long as the dev OAuth client id is in `GOOGLE_CLIENT_IDS`. No app change is needed.
- **Divergence from doc 14:** doc 14 sets overlay `GOOGLE_OIDC_ISSUER=http://localhost:4605`. This doc recommends keeping `https://accounts.google.com` and having social mint `iss=https://accounts.google.com`, so real device and web Google tokens keep verifying. Reconcile with the social owner.
- So `plugin/env/local.env` sets only `GOOGLE_JWKS_URL=http://localhost:4607/oauth2/v3/certs` (social's www.googleapis.com vhost) and keeps `GOOGLE_OIDC_ISSUER=https://accounts.google.com`.

**Optional extra:** a `mock-oauth2-server` container in profile `oidc-generic` for generic OIDC contract tests.

---

## 4. Email — Mailpit + HTTP-provider shims

- **Mailpit** [V] https://mailpit.axllent.org/docs/:
  - SMTP with STARTTLS/TLS and auth (including accept-any).
  - REST API (search and delete) and the **Send API `POST /api/v1/send`** [V] https://mailpit.axllent.org/docs/api-v1/.
  - Webhooks, chaos (forced SMTP errors), relay with an allowlist, POP3, tagging, SpamAssassin/Rspamd scoring.
  - Keeps the last 500 messages by default.
  - Env names used here: `MP_SMTP_AUTH_ACCEPT_ANY`, `MP_SMTP_AUTH_ALLOW_INSECURE` (already in the root compose), and `MP_DATABASE`, `MP_WEBHOOK_URL`, `MP_MAX_MESSAGES` [I names; check `mailpit --help`].
- **SMTP provider** (`EMAIL_PROVIDER=smtp`): point `SMTP_HOST=localhost` / `SMTP_PORT=1025` at Mailpit. This is the default local path.
- **Resend** (`EMAIL_PROVIDER=resend`): `resend-node` resolves `options.baseUrl ?? process.env.RESEND_BASE_URL || 'https://api.resend.com'` [V] https://raw.githubusercontent.com/resend/resend-node/canary/src/resend.ts. `plugin/messaging` exposes `POST /resend/emails` (+ `/emails/batch`), maps the request to Mailpit `/api/v1/send` and returns `{"id":"<uuid>"}`. Set `RESEND_BASE_URL=http://localhost:4700/resend`. This env var belongs to the SDK, not a project key, so it is §11-clean. Add it to the §10 list for completeness.
- **SES** (`EMAIL_PROVIDER=ses`): use the floci/LocalStack `sesv2` via `AWS_ENDPOINT_URL` / `SES_ENDPOINT`. Optionally a plugin forwarder polls LocalStack `/_aws/ses` and pushes messages into Mailpit so every provider ends up in one inbox [I].
- **ACS** (`EMAIL_PROVIDER=acs`): there is no emulator. Test it in sandbox; locally, switch the value to `smtp`. The provider choice is config, not code.
- **Email OTP for brands** lands in Mailpit. The console shows the extracted OTP using the same regex as SMS.

---

## 5. Sentry — local options

| Option | Weight | Fit with §11 | Notes |
|---|---|---|---|
| **No DSN** (default) | 0 | ✅ value only | The SDK no-ops when `SENTRY_DSN` is empty. Recommended default |
| **GlitchTip** | web + worker + pg + valkey, or all-in-one ≈256 MB [V] https://glitchtip.com/documentation/install | ✅ the DSN is a value | Sentry-protocol compatible. Reuse the plugin postgres/valkey (separate DB `glitchtip`). Port 8000 → map to **8030** |
| **Spotlight** | `npx @spotlightjs/spotlight` (UI + `spotlight mcp` for AI tools) [V] https://github.com/getsentry/spotlight. Default sidecar `http://localhost:8969/stream` [V Java docs] | ⚠ needs the SDK `spotlight` option, or the `SENTRY_SPOTLIGHT` env var [I] | Fine as a dev nicety only if `@sentry/node` reads `SENTRY_SPOTLIGHT` from env (verify). Otherwise it would need code, which §11 forbids |
| Self-hosted Sentry | 20+ containers, ≥16 GB | — | Rejected |

Flutter (`sentry_flutter`) and web follow the same rule: DSN by `--dart-define` / build env, and an empty DSN means disabled.

---

## 6. OVERALL WIRING DESIGN

### 6.1 Folder layout (CONTRACT §11)
```
plugin/
  README.md
  package.json                 # pnpm workspace root for @velvet-plugin/*
  compose.plugin.yml           # all emulator services + profiles
  env/
    local.env                  # overlay mode (backend on host)
    local.docker.env           # overlay mode (backend in container: service DNS names)
    transparent.env            # transparent mode (only creds + CA; base URLs = prod defaults)
  shared/                      # @velvet-plugin/shared: fastify bootstrap, /__admin/* (health, reset, events SSE),
                               #   event emitter → console, scenario engine, prod-refusal guard, otp-extract
  console/                     # @velvet-plugin/console  "Velvet Pitch Local Console"  :4800
  messaging/                   # @velvet-plugin/messaging  MSG91 + Gupshup + WA Cloud + Resend shim  :4700
  push/                        # @velvet-plugin/push       FCM v1 + token endpoint                   :4710
  kyc/                         # @velvet-plugin/kyc        Signzy / IDfy                             :4720
  payments/                    # @velvet-plugin/payments   Razorpay/X + Cashfree (doc 11)            :4010
  social/                      # @velvet-plugin/social     IG/FB/YT + Google OAuth/OIDC (doc 14)     :4600
  cloud/                       # floci config + seed (buckets, KMS key, SES identity)
  gateway/                     # transparent mode
    Caddyfile  Corefile  hosts.db  ca/ (generated, git-ignored)  scripts/{ca-export.sh,android-ca.sh,ios-ca.sh,mac-resolver.sh}
  scripts/
    up.sh  down.sh  seed.sh  android-reverse.sh  doctor.sh
```
- Every service is Node 24 + Fastify 5 with its own Dockerfile and a **shared base image** `plugin/shared/Dockerfile.base`.
- Root `package.json` scripts only delegate: `"plugin:up": "pnpm -C plugin up"` and `"plugin:down": "pnpm -C plugin down"`.
- **Move `mailpit` and `minio` out of the root `docker-compose.yml`** into `plugin/compose.plugin.yml` (§11: the root keeps only postgres and valkey). MinIO is replaced by floci S3, or kept under `plugin/cloud` if floci S3 lacks something.

### 6.2 Compose profiles
Run with `docker compose -f docker-compose.yml -f plugin/compose.plugin.yml --env-file plugin/env/compose.env --profile <p> up -d`.

| Profile | Services |
|---|---|
| *(none)* / `core` | postgres, valkey (root file. The root services have no profile, so they always start. `core` is a no-op alias for clarity) |
| `cloud-emu` | floci (+ complements per the floci doc), `cloud-seed` (one-shot) |
| `mocks` | mailpit, messaging, push, kyc, payments, social, console |
| `gateway` | coredns, caddy, `ca-init` (one-shot) — transparent mode |
| `obs` | glitchtip (optional) |
| `full` | every service above except `obs` (each service lists `profiles: ["mocks","full"]`, etc.) |

Skeleton:
```yaml
# plugin/compose.plugin.yml
x-plugin: &plugin
  restart: unless-stopped
  env_file: [plugin/env/plugin-services.env]          # PLUGIN_STRICT, CONSOLE_INGEST_URL, APP_ENV guard
  environment: { APP_ENV: local }                       # services refuse to boot if != local|test
  healthcheck: { test: ["CMD","node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/__admin/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"], interval: 5s, timeout: 3s, retries: 20 }
  networks: [velvet]
services:
  messaging: { <<: *plugin, build: ./plugin/messaging, profiles: [mocks, full], ports: ["4700:4700"],
               environment: { PORT: 4700, MAILPIT_URL: http://mailpit:8025, MESSAGING_DLR_TARGET: http://host.docker.internal:3000/v1/webhooks } }
  push:      { <<: *plugin, build: ./plugin/push, profiles: [mocks, full], ports: ["4710:4710"], environment: { PORT: 4710 } }
  console:   { <<: *plugin, build: ./plugin/console, profiles: [mocks, full], ports: ["4800:4800"],
               depends_on: { messaging: {condition: service_healthy}, push: {condition: service_healthy}, social: {condition: service_healthy}, payments: {condition: service_healthy} } }
  mailpit:   { image: axllent/mailpit:v1.x, profiles: [mocks, full], ports: ["1025:1025","8025:8025"], networks: [velvet],
               environment: { MP_SMTP_AUTH_ACCEPT_ANY: "1", MP_SMTP_AUTH_ALLOW_INSECURE: "1", MP_WEBHOOK_URL: http://console:4800/ingest/mailpit } }
  coredns:   { image: coredns/coredns:1.12.x, profiles: [gateway], command: ["-conf","/etc/coredns/Corefile"],
               volumes: ["./plugin/gateway:/etc/coredns:ro"], networks: { velvet: { ipv4_address: 172.30.0.53 } }, ports: ["127.0.0.1:53:53/udp"] }
  caddy:     { image: caddy:2.x, profiles: [gateway], volumes: ["./plugin/gateway/Caddyfile:/etc/caddy/Caddyfile:ro","caddydata:/data"],
               networks: { velvet: { ipv4_address: 172.30.0.10 } }, ports: ["127.0.0.1:443:443"] }
networks: { velvet: { ipam: { config: [{ subnet: 172.30.0.0/24 }] } } }
```
Pin exact image tags when implementing. `latest` is used in the root file today; fix that too.

### 6.3 Ports map

| Port | Service | UI |
|---|---|---|
| 5432 / 6379 | postgres / valkey (core) | — |
| 4566 | floci (cloud-emu) [per floci doc] | — |
| 4010 | payments (Razorpay/X/Cashfree) | `/__admin` |
| 4600 + 4601–4608 | social (doc 14): admin 4600; vhosts 4601 www.instagram.com · 4602 api.instagram.com · 4603 graph.instagram.com · 4604 graph.facebook.com · 4605 accounts.google.com · 4606 oauth2.googleapis.com · 4607 www.googleapis.com · 4608 youtubeanalytics.googleapis.com | `:4600/__admin`, health `:4600/healthz` |
| **4700** | messaging (MSG91/Gupshup/WA/Resend shim) | **`/` SMS+WA inbox** |
| **4710** | push (FCM v1 + token) | **`/` notification inbox** |
| 4720 | kyc (Signzy/IDfy) | `/__admin` |
| **4800** | **Velvet Pitch Local Console** | `/` |
| 1025 / 8025 | Mailpit SMTP / UI+API | `/` |
| 8030 | GlitchTip (obs) | `/` |
| 8969 | Spotlight (host `npx`, optional) | `/` |
| 53/udp, 443 | CoreDNS / Caddy (gateway; bound to 127.0.0.1) | — |
| 3000 | backend (serves web + `/v1`) | — |

### 6.4 `plugin/env/local.env` (overlay mode; backend on the host via `pnpm dev`)
The backend loads it with `dotenv -e plugin/env/local.env -- pnpm --filter @velvet/backend dev` or `node --env-file=.env --env-file=plugin/env/local.env`, so later files win. **Only values here, no new behaviour keys:**
```dotenv
APP_ENV=local
# messaging / OTP
OTP_PROVIDER=msg91
MSG91_API_BASE=http://localhost:4700/msg91
GUPSHUP_API_BASE=http://localhost:4700/gupshup
OTP_API_KEY=local-msg91-authkey
OTP_SMS_TEMPLATE_ID=local-dlt-template
# push
FCM_API_BASE=http://localhost:4710
FCM_PROJECT_ID=velvet-local
FCM_CREDENTIALS=@plugin/push/fake-sa.json        # fake SA (throwaway RSA key generated by plugin)
GOOGLE_TOKEN_URL=http://localhost:4606/token     # social oauth2.googleapis.com vhost; dispatches jwt-bearer grants → shared token module
# google sign-in
GOOGLE_OIDC_ISSUER=https://accounts.google.com
GOOGLE_JWKS_URL=http://localhost:4607/oauth2/v3/certs   # union JWKS (local key + real Google keys)
GOOGLE_CLIENT_IDS=velvet-local.apps.googleusercontent.com,<dev-android-client-id>,<dev-web-client-id>
GOOGLE_OAUTH_BASE=http://localhost:4605
# social / payments / kyc  (values per docs 11 & 14)
RAZORPAY_API_BASE=http://localhost:4010
RAZORPAY_CHECKOUT_URL=http://localhost:4010/v1/checkout.js
CASHFREE_PG_BASE=http://localhost:4010/cashfree/pg
CASHFREE_PAYOUT_BASE=http://localhost:4010/cashfree/payout
CASHFREE_VERIFICATION_BASE=http://localhost:4010/cashfree/verification
INSTAGRAM_OAUTH_BASE=http://localhost:4601
INSTAGRAM_API_BASE=http://localhost:4602
INSTAGRAM_GRAPH_BASE=http://localhost:4603
FACEBOOK_GRAPH_BASE=http://localhost:4604
YOUTUBE_API_BASE=http://localhost:4607/youtube/v3
YOUTUBE_ANALYTICS_BASE=http://localhost:4608/v2
KYC_PROVIDER=signzy
KYC_API_BASE=http://localhost:4720/signzy
# email
EMAIL_PROVIDER=smtp
SMTP_HOST=localhost
SMTP_PORT=1025
RESEND_BASE_URL=http://localhost:4700/resend     # used only if EMAIL_PROVIDER=resend
# cloud (floci)
CLOUD_PROVIDER=aws
AWS_ENDPOINT_URL=http://localhost:4566
S3_FORCE_PATH_STYLE=true
AWS_ACCESS_KEY_ID=test
AWS_SECRET_ACCESS_KEY=test
# observability
SENTRY_DSN=
# SENTRY_DSN=http://<key>@localhost:8030/1   # obs profile
```
- **Token endpoint routing:** `GOOGLE_TOKEN_URL` is one URL for both Google OAuth code exchange (social) and SA JWT-bearer (push). The social emulator therefore **dispatches on `grant_type`**: `authorization_code`/`refresh_token` are handled locally, and `jwt-bearer` is handled by the shared token module. Both services import `@velvet-plugin/shared/google-token`.
- **`local.docker.env`** is the same file with `localhost:<port>` replaced by `messaging:4700`, `push:4710`, and so on, for a containerized backend. Generate it from `local.env` with `scripts/gen-docker-env.sh` (a sed over the port→service map) so the two never drift.
- **Browser-facing URLs** (`RAZORPAY_CHECKOUT_URL`, `GOOGLE_OAUTH_BASE`, `INSTAGRAM_OAUTH_BASE`) stay `localhost:*` in both files. They are opened by the browser or device, not the backend.
- §11 says "console OTP logging removed". **Remove the `console` value from `OTP_PROVIDER`** in `backend/src/config/env.schema.ts` and default it to `msg91`. Likewise `KYC_PROVIDER` default `mock` → `signzy`.

### 6.5 Transparent mode — `plugin/gateway`
**Goal:** base URLs stay at production defaults. Only credentials and CA trust differ (`plugin/env/transparent.env`).

**DNS (`Corefile`, CoreDNS):**
```
. {
  hosts /etc/coredns/hosts.db {
    172.30.0.10 api.razorpay.com checkout.razorpay.com sandbox.cashfree.com api.cashfree.com payout-api.cashfree.com
    172.30.0.10 www.instagram.com api.instagram.com graph.instagram.com graph.facebook.com
    172.30.0.10 www.googleapis.com oauth2.googleapis.com accounts.google.com youtubeanalytics.googleapis.com www.youtube.com
    172.30.0.10 fcm.googleapis.com control.msg91.com api.msg91.com api.gupshup.io enterprise.smsgupshup.com api.resend.com
    172.30.0.10 api.signzy.app api.idfy.com s3.ap-south-1.amazonaws.com kms.ap-south-1.amazonaws.com email.ap-south-1.amazonaws.com
    fallthrough
  }
  forward . 1.1.1.1 8.8.8.8
  log
}
```
For host-side clients (devices), use `127.0.0.1` in place of `172.30.0.10` through a second view, or rely on the `127.0.0.1:443` publish.

**TLS + routing (`Caddyfile`, Caddy):**
```
{ local_certs  # Caddy internal CA → /data/caddy/pki/authorities/local/root.crt
  servers { protocols h1 h2 } }
control.msg91.com, api.msg91.com { reverse_proxy messaging:4700 { header_up X-Plugin-Upstream msg91 } }
api.gupshup.io, enterprise.smsgupshup.com { reverse_proxy messaging:4700 { header_up X-Plugin-Upstream gupshup } }
api.resend.com { reverse_proxy messaging:4700 { header_up X-Plugin-Upstream resend } }
fcm.googleapis.com { reverse_proxy push:4710 }
# social vhosts (doc 14): each real host → its dedicated social port, so the emulator sees the same paths as prod
www.instagram.com     { reverse_proxy social:4601 }
api.instagram.com     { reverse_proxy social:4602 }
graph.instagram.com   { reverse_proxy social:4603 }
accounts.google.com   { reverse_proxy social:4605 }
oauth2.googleapis.com { reverse_proxy social:4606 }      # /token dispatches jwt-bearer (FCM SA) to shared token module
youtubeanalytics.googleapis.com { reverse_proxy social:4608 }
www.youtube.com       { reverse_proxy social:4607 }      # fake watch/shorts pages for URL paste/preview
graph.facebook.com {
  @wa path_regexp wa ^/(v[0-9.]+/)?[0-9]+/(messages|message_templates)$
  handle @wa { reverse_proxy messaging:4700 { header_up X-Plugin-Upstream meta-wa } }
  handle     { reverse_proxy social:4604 }
}
www.googleapis.com {                                     # shared host → route by path
  @social path /youtube/* /oauth2/v3/* /oauth2/v1/certs
  handle @social { reverse_proxy social:4607 }
  # future non-social googleapis paths (none used today) → their emulator, else 404 so nothing leaks to real Google
  handle { respond "plugin-gateway: no emulator for {path}" 404 }
}
# … razorpay/cashfree → payments:4010, signzy/idfy → kyc:4720, *.amazonaws.com → floci:4566
```
- `plugin/messaging` routes by `X-Plugin-Upstream` (transparent) **or** by path prefix (overlay). `plugin/social` instead uses one port per real host (4601–4608, doc 14), so paths are identical in both modes and it derives absolute URLs from the request origin.
- `ca-init` one-shot copies Caddy's root to `plugin/gateway/ca/root.crt` (git-ignored). Alternative: `mkcert` with a stable CA across machines.

**Containers (backend in docker):**
```yaml
api:
  dns: [172.30.0.53]
  environment: { NODE_EXTRA_CA_CERTS: /plugin-ca/root.crt }
  volumes: ["./plugin/gateway/ca:/plugin-ca:ro"]
```
Node reads `NODE_EXTRA_CA_CERTS` once at process start [I, well-known Node behaviour]. Non-Node tools (curl, aws-cli) in the same container also need `SSL_CERT_FILE`, or the cert added to `/usr/local/share/ca-certificates` + `update-ca-certificates`.

**Backend on the host (`pnpm dev`):**
- `NODE_EXTRA_CA_CERTS=plugin/gateway/ca/root.crt`.
- DNS: `plugin/gateway/scripts/mac-resolver.sh` writes `/etc/hosts` lines `127.0.0.1 api.razorpay.com …` between `# >>> velvet-plugin` markers, and `plugin:down` removes them. ⚠ This hijacks those hostnames for the **whole Mac** (your browser too) while it is on. Prefer containerized-backend transparent mode, and use overlay mode day-to-day.

**Browsers (web on :3000 loading `checkout.razorpay.com`):** the browser needs the CA trusted. Run `mkcert -install` (macOS keychain + Firefox NSS) or `security add-trusted-cert -d -r trustRoot -k ~/Library/Keychains/login.keychain-db root.crt`. Also needs the `/etc/hosts` lines above.

**Android emulator:**
- **DNS:** the emulator reads the host's `/etc/resolv.conf` and **ignores `/etc/hosts`**. Use `emulator -avd <name> -dns-server 127.0.0.1` with CoreDNS published on `127.0.0.1:53/udp` [V] https://developer.android.com/studio/run/emulator-networking-dns. The device-view hosts file must answer `10.0.2.2`, not 127.0.0.1, because `10.0.2.2` is the host loopback from inside the emulator. Give CoreDNS a second server block `:53 { view device { expr client_ip() … } }`, or run a second CoreDNS on `127.0.0.1:5354` and use `-dns-server` with a port-53-only constraint (see the "verify" note).
- **CA:** Dart `HttpClient` **does not honour user-installed CAs** [V forum, flagged] https://lore.proxmox.com/pve-devel/20250904100956.79194-1-s.shaji@proxmox.com/T/, and `network_security_config` debug-overrides would be app config (§11-dirty). So install the CA into the **system store** of a non-Play "Google APIs" AVD. Script `plugin/gateway/scripts/android-ca.sh`:
  - API ≤ 33: `emulator -writable-system`, `adb root && adb remount`, push `<hash>.0` to `/system/etc/security/cacerts/`.
  - API 34+: the CA store moved to APEX `/apex/com.android.conscrypt/cacerts`, so use the tmpfs-mount + `nsenter` technique [I].
  - Native SDK WebViews (Razorpay/Cashfree checkout) then trust it too.
- **Simplest path:** mobile apps don't need transparent mode. They talk only to our backend. Payment checkout URLs come from `GET /v1/payments/config` (config values), and Google Sign-In stays real thanks to the union JWKS. So **use overlay mode for devices** and transparent mode only for backend containers.

**iOS simulator:**
- **CA:** `xcrun simctl keychain booted add-root-cert plugin/gateway/ca/root.crt` [V Proxyman guide] https://proxyman.com/posts/2021-04-17-Install-Certificate-For-iOS-Simulator-On-Xcode-12.5.html. Dart on iOS defers to platform trust [I].
- **DNS:** the simulator uses the macOS resolver. Sources conflict on whether it honours `/etc/hosts` [V conflict]. Use `/etc/resolver/<domain>` files (`nameserver 127.0.0.1`) written by `mac-resolver.sh`, or the `/etc/hosts` block, then test with `scripts/doctor.sh`.

### 6.6 How each client reaches the stack (overlay mode)

| Client | Backend URL | Plugin URLs (checkout, OAuth consent, console) |
|---|---|---|
| Web (Next.js static, served by the backend at :3000) | same origin | `localhost:4010`, `localhost:4601` (IG consent) and `localhost:4605` (Google consent) straight from the browser |
| Android emulator | `http://10.0.2.2:3000` via `--dart-define=API_BASE_URL`, **or** `adb reverse tcp:3000 tcp:3000` → `localhost:3000` | `plugin/scripts/android-reverse.sh` runs `adb reverse` for 3000, 4010, 4600–4608, 4700, 4710, 4800. **The localhost URLs in `local.env` then work unchanged on the device.** Recommended, because it avoids rewriting browser-facing URLs to 10.0.2.2 |
| iOS simulator | `http://localhost:3000` (it shares the host network) | `localhost:*` as-is |
| Physical device (same Wi-Fi) | `http://<LAN-IP>:3000` | Generate `local.lan.env` with the LAN IP (`scripts/gen-lan-env.sh`). Android needs a cleartext allowance for debug builds. Prefer `adb reverse` over USB |
| Backend in container | — | `local.docker.env` (service names) |

### 6.7 Velvet Pitch Local Console (`plugin/console`, :4800)
- **Ingest:** each emulator (via `@velvet-plugin/shared`) POSTs `{ts, service, upstream, method, path, status, ms, phone?, email?, token?, summary, reqBody, resBody}` to `POST /ingest`. Mailpit pushes via `MP_WEBHOOK_URL`. Bodies are redacted for `authkey|apikey|Authorization|client_secret`.
- **Store:** an in-memory ring buffer (10k) plus optional SQLite. SSE `GET /events` feeds the UI.
- **Tabs:**
  - **Timeline**: all traffic, filterable by service, phone or email, with correlation by `X-Request-Id` from the backend.
  - **Phones**: embedded messaging inbox with the latest OTP per phone.
  - **Email**: Mailpit iframe and latest email OTP.
  - **Push**: notification cards.
  - **Payments**: orders, payments, payouts, plus "trigger webhook" / "settle payout" buttons proxied to `/__admin` of 4010.
  - **Social**: personas, consent log, scenarios.
  - **KYC**: verification requests and verdict override.
  - **Identity**: "mint Google idToken for persona" (copy as `curl /v1/auth/google`).
  - **Scenarios**: a global fault-injection panel.
  - **Health**: every `/__admin/health`.
- **Actions:** `Reset all` (calls every `/__admin/reset` and Mailpit `DELETE /api/v1/messages`) and `Snapshot / restore` of emulator state for reproducible e2e.

### 6.8 Healthchecks and seed order
1. `postgres`, `valkey` healthy (existing healthchecks).
2. `floci` healthy → `cloud-seed` one-shot: S3 buckets `velvet-public`/`velvet-private` + policy, KMS key + alias, SES verified identity `no-reply@velvet.local`, Secrets Manager entries. It writes resolved ids to `plugin/env/.generated.env`.
3. `mailpit` up (TCP 8025).
4. `messaging`, `push`, `kyc`, `payments`, `social` healthy (`/__admin/health`). Each loads its seed on boot: `PLUGIN_SEED=velvet`, so personas, test phones (`+91 90000 0000x`), test bank accounts and FCM test tokens are deterministic.
5. `console` (`depends_on` all of the above, `service_healthy`).
6. `gateway` profile only: `ca-init` → `coredns`, `caddy` healthy (`caddy validate`, plus `dig @172.30.0.53 api.razorpay.com`).
7. Backend: `prisma migrate deploy` → `pnpm --filter @velvet/backend seed` (app data, which references persona ids from step 4) → `start`.

`plugin/scripts/doctor.sh` checks each base URL in the active env file with `curl -fsS <base>/__admin/health` (or a HEAD in transparent mode, via `--resolve`) and prints a table.

### 6.9 Keeping the plugin out of production (no mock code in the main project)
1. **Build exclusion:**
   - The root `.dockerignore` lists `plugin/`.
   - The backend Dockerfile uses `pnpm deploy --filter @velvet/backend --prod`, and `@velvet-plugin/*` are never dependencies of `@velvet/*` (enforced by an `eslint`/`dependency-cruiser` rule plus `pnpm why`).
   - `turbo prune @velvet/backend` never pulls in `plugin/`.
2. **CI guards:**
   - A job fails if `grep -RIl "plugin/\|@velvet-plugin\|localhost:47\|localhost:46\|localhost:40" backend/src frontend infra packages velvet_pitch_app` finds anything, or if the built image contains `/app/plugin` (`docker run --rm img test ! -e /app/plugin`).
   - CI e2e may use `plugin/` explicitly (§11).
3. **Runtime refusal on the plugin side:** `@velvet-plugin/shared` refuses to start unless `APP_ENV ∈ {local,test}`. It binds `0.0.0.0` only inside the compose network and publishes ports on `127.0.0.1`.
4. **Runtime refusal on the backend side** (a generic config-hygiene check, not mock logic). This is the one guard inside the main project. In `env.schema.ts` `superRefine`, when `APP_ENV=prod`:
   - Reject any `*_BASE`, `*_URL`, `*_ENDPOINT`, `*_ISSUER`, `SMTP_HOST` or `AWS_ENDPOINT_URL` whose host is loopback, RFC1918, `*.local`, `*.localhost`, `host.docker.internal`, `10.0.2.2`, or a bare compose service name with no dot.
   - Reject non-`https:` schemes.
   - Reject `NODE_EXTRA_CA_CERTS` being set.
   - Require `GOOGLE_OIDC_ISSUER=https://accounts.google.com` and `GOOGLE_JWKS_URL` on `googleapis.com`.

   This extends the existing `CLOUD_PROVIDER=local` / `OTP_PROVIDER=console` prod checks in `backend/src/config/env.schema.ts`. Those two checks become obsolete once the `console`/`local` values are removed per §11.
5. **Infra:** Terraform/Bicep and deploy workflows never reference `plugin/env/*`. Secrets managers hold prod values only.

---

## 7. Open items / verify before building
1. MSG91: the exact v5 OTP send/verify response JSON, GET vs POST for verify, the `/api/v5/flow` body, and whether a WhatsApp `bulk/` endpoint exists. Check https://docs.msg91.com in the panel; public search turned up only third-party summaries [V conflict].
2. Gupshup: the `template` vs `message` field name [V conflict], and the enterprise SMS plain-text response format.
3. Whether `@sentry/node` reads `SENTRY_SPOTLIGHT` from env. If not, Spotlight is out and GlitchTip is the obs option.
4. Android emulator `-dns-server` with a non-53 port, and the API 34+ system-CA injection procedure. The overlay + `adb reverse` path avoids both issues.
5. Contract additions: `GUPSHUP_SMS_API_BASE`, and listing `RESEND_BASE_URL` / `SENTRY_DSN` in §10. Siblings 11 and 14 must drop `INTEGRATIONS_MODE` / `mocks/` wording and adopt `/__admin/*` + `@velvet-plugin/shared`.

## Sources
- MSG91: https://github.com/MSG91/sendotp-node · https://www.npmjs.com/package/msg91-v5 · https://jentic.com/apis/msg91.com/msg91.md · https://web2.msg91.com/in/whatsapp · https://msg91.com/help/whatsapp/whatsapp-otp
- Gupshup: https://docs.gupshup.io/reference/template-messages-2 · https://docs.gupshup.io/reference/sending-authentication-template · https://docs.gupshup.io/docs/send-message-to-single-number · https://docs.gupshup.io/docs/getting-started-with-sms-api
- WhatsApp mocks: https://github.com/mjarkk/whatsapp-dev · https://hub.docker.com/r/rgummich/whatsapp-bizapi-mock · https://www.pkgstats.com/pkg:whatsapp-business-mock
- Firebase: https://firebase.google.com/docs/emulator-suite/install_and_configure · https://github.com/firebase/firebase-admin-go/issues/385 · https://github.com/firebase/firebase-admin-java/pull/803 · https://raw.githubusercontent.com/firebase/firebase-admin-node/master/src/messaging/messaging.ts · https://raw.githubusercontent.com/firebase/firebase-admin-node/master/src/messaging/messaging-api-request-internal.ts · https://raw.githubusercontent.com/firebase/firebase-admin-node/master/src/app/credential-internal.ts · https://firebase.google.com/support/release-notes/admin/node.md.txt
- Google auth: https://raw.githubusercontent.com/googleapis/google-auth-library-nodejs/main/src/auth/oauth2client.ts · https://raw.githubusercontent.com/googleapis/google-auth-library-nodejs/main/src/auth/jwtclient.ts · https://github.com/navikt/mock-oauth2-server
- Email: https://mailpit.axllent.org/docs/ · https://mailpit.axllent.org/docs/api-v1/ · https://raw.githubusercontent.com/resend/resend-node/canary/src/resend.ts
- Sentry: https://github.com/getsentry/spotlight · https://docs.sentry.io/platforms/java/integrations/spotlight · https://glitchtip.com/documentation/install · https://glitchtip.com/assets/compose.minimal.yml
- Devices: https://developer.android.com/studio/run/emulator-networking-dns · https://developer.android.com/training/articles/security-config · https://lore.proxmox.com/pve-devel/20250904100956.79194-1-s.shaji@proxmox.com/T/ · https://proxyman.com/posts/2021-04-17-Install-Certificate-For-iOS-Simulator-On-Xcode-12.5.html · https://proandroiddev.com/proxy-your-android-emulator-and-ios-simulator-to-your-local-docker-stack-d251321d8017
