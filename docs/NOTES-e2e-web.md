# Web E2E notes

Browser click-through suite for the brand web app and the admin console, run against the live backend on `http://localhost:8090` with real Chrome via `playwright-core` (`backend/node_modules`).

## Running

```
node tools/e2e/run-all.mjs
node tools/e2e/brand-ops.mjs
```

Scripts: `brand-auth`, `brand-wizard`, `brand-ops`, `brand-billing`, `admin-a` (login, creators, trust, contact reveal), `admin-b` (brands, campaigns, approvals, execution, KYC), `admin-c` (payouts, discrepancies, fee rules, integrations, roles, staff, moderation, audit, DSR, incidents, settings). Shared helpers live in `tools/e2e/lib.mjs`. Failure screenshots go to `.local/shots/e2e/`.

## Prerequisites

- API and worker on 8090, Postgres, Redis, AWS stand-in on 4567 (KYC viewer needs S3).
- Payments fake for `brand-billing`: `PORT=4010 APP_ENV=local PAYMENTS_BACKEND_WEBHOOK_BASE=http://localhost:8090/v1/webhooks node plugin/payments/dist/server.js`.
- Passwords and the admin TOTP secret are read from the root `.env`.
- The suite resets its own data through `psql` (applications back to `applied`, a KYC document file key, two invoices back to `pending`), so it can be re-run.
- Admin TOTP codes are single use. `freshTotp()` waits for the next 30 second window, so admin scripts pause between step-ups.

## Checks beyond the click-throughs

- Cookies are `__Host-velvet_*`, HttpOnly and Secure.
- Mutations without the `X-CSRF` header return 403.
- Protected pages redirect to login without a session.
- Brand pages: no creator email or phone pattern in HTML or API JSON; admin contact stays masked until the reveal dialog (reason code plus MFA step-up).
- Every visited page was checked for horizontal overflow at 390px wide.
- Contact-reveal, KYC viewer (watermark text visible), payout release, role create, staff invite, integrations save and exports all go through the step-up prompt.

## Bugs found and fixed

1. Brand and admin export sheets sent field keys the backend rejects (`views`, `payoutAmount`, `cityTier`, `languages`, `brand`, `creator`, and report-style campaign fields), so every export returned 400. Field lists now match `EXPORT_SCOPES`.
2. Admin Roles page crashed ("object is not iterable"): `/admin/roles` and `/admin/permissions` return `{ data: [...] }`. The api-client now unwraps both.
3. Admin DSR queue crashed (`userId` undefined): the API returns `user: { id, name, kind }`. The page now reads that shape.
4. Admin step-up OTP input rendered a single cell (container had no width), so no code could be typed. Container is `w-full` and cells are `flex-1`.
5. Admin create-campaign wizard: the `Continue` button was replaced in place by a submit button on the last step, so the click submitted the form and created the campaign early. Both buttons now have distinct keys.
6. Creator handles rendered as `@@handle` in admin creators list, detail and approvals (stored handles already carry `@`).
7. KYC document eye button appeared for documents with no uploaded file and only failed with a toast. The KYC overview now returns `hasFile`, and the admin page shows the button only when it is true.
8. Staff invite and admin login placeholders suggested `@velvetpitch.in` while the backend requires `velvetpitch.com`.

## Observations not changed

- `legal/terms` still lists `legal@velvetpitch.in`.
- The brand login hero copy overlaps a floating decorative card at the lower left (logo and theme work was out of scope).
- The shared dev database contains many `Brand A/B ...` rows left by backend tests, which shows up in the admin brand pickers.
