# @velvet-plugin/push (:4710)

Fake FCM HTTP v1 for the backend `infra/push` service (CONTRACT §13), plus the Google token endpoint for service-account JWT-bearer grants and a device notification inbox.

## Wiring

```dotenv
FCM_API_BASE=http://localhost:4710
FCM_PROJECT_ID=velvet-local
FCM_CREDENTIALS=<plugin/shared/gcp-dummy-sa.json, raw or base64>
GOOGLE_TOKEN_URL=http://localhost:4606/token
```
`GOOGLE_TOKEN_URL` normally points at `plugin/social` (which also handles OAuth code exchange). This service serves the same JWT-bearer grant at `POST /token` (and `/oauth2/v4/token`) when social is not running. Transparent mode: `fcm.googleapis.com` → here.

## Endpoints

- `POST /token` – `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=…` → `{"access_token":"ya29.local-…","expires_in":3599,"token_type":"Bearer"}`. With `PLUGIN_STRICT=1` the assertion must be RS256-signed by a trusted service account (bundled dummy SA + `GOOGLE_SA_KEY_FILES`) and FCM calls must carry an issued token.
- `POST /v1/projects/:projectId/messages:send` – validates the v1 schema (exactly one of token/topic/condition, string-only data, android priority/ttl, webpush https link, size) and returns `{"name":"projects/…/messages/0:…"}`; `validate_only` supported. Also served under `/fcm/...`.
- Inbox: `GET /` devices and topics, `GET /device/:token` notification cards (title, body, image, data, channel, priority, TTL, raw JSON), register / kill tokens from the UI.
- Test API: `GET/DELETE /__admin/messages?token=&topic=`, `GET/POST /__admin/tokens`, `POST /__admin/tokens/:token/kill`, `DELETE /__admin/tokens/:token`, plus the shared `/__admin/*` endpoints.

## Error tokens

| Token prefix / state | Response |
|---|---|
| `dead-`, `unregistered-` | 404 `NOT_FOUND` + FcmError `UNREGISTERED` |
| `invalid-` | 400 `INVALID_ARGUMENT` |
| `quota-` | 429 `RESOURCE_EXHAUSTED` + `QUOTA_EXCEEDED`, `Retry-After` |
| `unavailable-` | 503 `UNAVAILABLE` |
| `mismatch-` | 403 `PERMISSION_DENIED` + `SENDER_ID_MISMATCH` |

Scenarios (target = token or topic): `unregistered`, `invalid_argument`, `quota_exceeded`, `sender_id_mismatch`, `internal`, `unavailable`, `auth_invalid`, `rate_limited`, `latency_ms`. Seed tokens: `local-device-1..3`. `FCM_PROJECT_IDS` restricts accepted project ids.

## Relay to real FCM

`PUSH_RELAY_TO_REAL=1` + `PUSH_RELAY_SA_FILE=/path/dev-firebase-sa.json` (+ optional `PUSH_RELAY_PROJECT_ID`) forwards every accepted message whose token does not start with `local-` to the real FCM so a physical test phone still receives it. The relay result is shown on the card.
