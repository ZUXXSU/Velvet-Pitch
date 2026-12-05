# @velvet-plugin/messaging (:4700)

Emulates every messaging provider the backend `infra/otp` adapters and Resend mail adapter call, plus a phone inbox.

## Overlay mode base URLs

```dotenv
MSG91_API_BASE=http://localhost:4700/msg91
GUPSHUP_API_BASE=http://localhost:4700/gupshup
GUPSHUP_SMS_API_BASE=http://localhost:4700/gupshup-sms
RESEND_BASE_URL=http://localhost:4700/resend
FACEBOOK_GRAPH_BASE=http://localhost:4604
```
`plugin/social` proxies `/{version}/{phone-number-id}/messages` to this service; it is also served at `/meta/...` and at the root path. In transparent mode the gateway forwards `control.msg91.com`, `api.gupshup.io`, `enterprise.smsgupshup.com`, `api.resend.com` and the WhatsApp paths of `graph.facebook.com` here (routed by `Host` or `X-Plugin-Upstream`).

## Endpoints

| Provider | Endpoint |
|---|---|
| MSG91 | `POST/GET /api/v5/otp`, `GET/POST /api/v5/otp/verify`, `GET/POST /api/v5/otp/retry` (`retrytype=voice` shows a call bubble), `POST /api/v5/flow`, `POST /api/v5/whatsapp/whatsapp-outbound-message/` and `/bulk/` |
| Gupshup WhatsApp | `POST /wa/api/v1/template/msg`, `POST /wa/api/v1/msg` (form-urlencoded, `apikey` header) → `202 {"status":"submitted","messageId"}` |
| Gupshup SMS | `POST /sm/api/v1/msg` (api.gupshup.io, used by the backend SMS fallback) and `GET/POST /GatewayAPI/rest?method=SendMessage…` (enterprise, plain-text `success \| 91… \| id \|`) |
| Meta Cloud API | `POST /{version}/{phone-number-id}/messages`, `GET /{waba}/message_templates` |
| Resend | `POST /emails`, `POST /emails/batch`, `GET /emails/:id` → forwarded to Mailpit `POST /api/v1/send` |

## Inbox and test API

- `GET /` phones with unread counts and last OTP, `GET /phone/+91…` chat thread (WhatsApp green, SMS grey, voice pink, OTP chip with copy), `/ui/email`, `/ui/scenarios`, `/ui/requests`.
- `GET /__admin/otp/latest?to=91…&wait=5s&since=` → `{otp, channel, provider, at}` (long-poll), `GET/DELETE /__admin/messages?to=&since=&channel=`, `GET /__admin/phones`, `POST /__admin/messages/:id/status` to force a DLR.
- Shared admin: `/__admin/health`, `/__admin/reset`, `/__admin/snapshot`, `/__admin/scenario`, `/__admin/events` (SSE), `/__admin/clock`.

## Faults

Scenarios (global or `target` = E.164 phone / email): `wa_not_on_whatsapp` (`params.mode = sync|dlr`; Gupshup 1002, Meta 131026, MSG91 400 so the backend falls back to SMS), `dlt_template_mismatch`, `auth_invalid` (401 per provider shape), `rate_limited` (429), `unavailable`, `latency_ms`, `drop_dlr`, `delay_delivery`, `delivery_failed`, `otp_expired`, `email_bounce`.

Magic numbers (last digits): `1002` not on WhatsApp · `0418` DLT reject · `0429` rate-limited · `0000` DLR dropped · `0500` DLR failure. Emails starting with `bounce@` bounce.

## DLR webhooks

Set `MESSAGING_DLR_TARGET=http://host.docker.internal:8080/v1/webhooks` to receive provider-shaped receipts at `/msg91`, `/gupshup`, `/gupshup-sms`, `/meta` (signed `X-Hub-Signature-256` when `META_APP_SECRET` is set). Per-provider overrides: `MESSAGING_DLR_TARGET_MSG91|GUPSHUP|GUPSHUP_SMS|META`.

## Other env

`MAILPIT_URL`, `MSG91_AUTHKEYS`, `GUPSHUP_API_KEYS`, `GUPSHUP_SMS_USERS` (`userid:password`), `META_WA_TOKENS`, `RESEND_API_KEYS` (checked only with `PLUGIN_STRICT=1`), `DLT_TEMPLATE_IDS` (strict DLT allow-list), `MSG91_TEMPLATES` / `GUPSHUP_TEMPLATES` / `META_WA_TEMPLATES` (JSON id → text with `##var##` or `{{1}}`), `DELIVERY_DELAY_MS`, `READ_DELAY_MS`, `MESSAGING_RETENTION`.

Compose: `compose.fragment.yml` (build context is `plugin/`).
