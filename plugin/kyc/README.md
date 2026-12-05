# @velvet-plugin/kyc (:4720)

Signzy and IDfy compatible endpoints matching `backend/src/modules/money/providers/{signzy,idfy}.provider.ts`.

## Wiring

```dotenv
KYC_PROVIDER=signzy
KYC_API_BASE=http://localhost:4720/signzy
KYC_API_KEY=local-signzy-key

KYC_PROVIDER=idfy
KYC_API_BASE=http://localhost:4720/idfy
KYC_API_KEY=local-idfy-account:local-idfy-key
```
Transparent mode: `api.signzy.app` / `api-preproduction.signzy.app` (`/api/v3/...`) and `eve.idfy.com` (`/v3/...`) are routed here by `Host`.

## Endpoints

| Provider | Endpoint |
|---|---|
| Signzy (`Authorization` header) | `POST /pan/fetchV2`, `POST /pan-aadhaar-link/status`, `POST /gst/gstn-detailed-search`, `POST /digilocker/createUrl`, `POST /digilocker/getEaadhaar` (409 while consent is pending), `POST /bankaccountverification/bankaccountverifications` |
| IDfy (`account-id` + `api-key`) | `POST /tasks/sync/verify_with_source/{ind_pan,ind_pan_aadhaar_link,ind_gst_certificate,validate_bank_account}`, `POST /tasks/async/ind_digilocker_fetch_documents` (202), `GET /tasks?request_id=` |
| DigiLocker consent | `GET/POST /digilocker/consent/:requestId` – Velvet consent page, then redirect to the backend `redirectUrl` with `requestId` and `status` |

## Magic values

| Input | Outcome |
|---|---|
| PAN digits `0000` (e.g. `ABCPV0000K`) | not found |
| PAN digits `1111` | inoperative (not Aadhaar-seeded) |
| PAN digits `2222` | name mismatch |
| PAN digits `3333` / `4444` | seeding missing → link API says NOT_LINKED / LINKED |
| PAN digits `5555` / `6666` | provider 500 / 4 s latency |
| IFSC malformed, `XXXX…`, `INVL0000000`, `ABCD0000000` | invalid IFSC |
| Account ending `0000` / `4444` | account not found / closed |
| Account ending `1111` | name mismatch |
| Account ending `2222` | pending, completed later via callback |
| Account ending `3333` | provider 500 |
| GSTIN with embedded PAN digits `0000` / `1111` / `5555` | not found / cancelled / 500 |

Everything else verifies. Signzy PAN receives only the number, so the registered name comes from overrides, `KYC_PAN_NAMES` (JSON PAN → name), the built-in seed or `KYC_DEFAULT_PAN_NAME`; IDfy echoes the submitted `full_name`. Overrides: UI `/ui/verdicts` or `POST /__admin/verdicts {kind: pan|bank|gstin, key, outcome, name?}`.

Scenarios: `pan_not_found`, `pan_inoperative`, `name_mismatch`, `bank_invalid`, `bank_pending`, `digilocker_approve`, `digilocker_deny`, `provider_error`, `auth_invalid`, `rate_limited`, `unavailable`, `latency_ms`.

## Async callbacks

With `KYC_CALLBACK_BASE=http://host.docker.internal:8080` the emulator POSTs to `/v1/webhooks/kyc/signzy` or `/v1/webhooks/kyc/idfy` when DigiLocker consent completes or a pending bank check settles. Headers: `x-kyc-event`, `x-kyc-provider`, `x-kyc-timestamp`, and when `KYC_WEBHOOK_SECRET` is set `x-kyc-signature` = hex HMAC-SHA256(secret, raw body) and `x-kyc-signature-v2` = hex HMAC-SHA256(secret, `${timestamp}.${body}`). Per-provider override: `KYC_CALLBACK_URL_SIGNZY|IDFY`. `KYC_DIGILOCKER_AUTO=approve|deny` completes consent automatically after 1.5 s; `KYC_ASYNC_DELAY_MS` controls pending bank checks.

UI: `/` checks timeline, `/ui/digilocker`, `/ui/verdicts`, `/ui/scenarios`. Admin: `/__admin/verifications`, `/__admin/verdicts`, `/__admin/digilocker[/:id]` plus the shared `/__admin/*`. Strict mode keys: `KYC_SIGNZY_KEYS`, `KYC_IDFY_CREDENTIALS` (`account:key`).
