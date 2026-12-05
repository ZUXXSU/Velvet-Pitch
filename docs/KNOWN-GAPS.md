# Velvet Pitch — Known Gaps and Unverified Items

Current list as of 2026-11-25. The earlier "never built or run" checklist is obsolete: install, typecheck, unit, e2e, smoke, live flows, Flutter analyze/test and web/APK builds have all run (numbers in [STATUS.md](STATUS.md)).

## Not verifiable in the author's environment

- Docker compose, the plugin gateway, floci (Azure/GCP emulation), OpenTofu stacks and real cloud deploys. Run `tofu validate`, `tflint` and a staging deploy per cloud before production.
- Real providers: Razorpay/RazorpayX, Cashfree, Meta (Instagram), Google (YouTube, sign-in), KYC vendors, SMS/WhatsApp, FCM. Webhook signature formats and vendor endpoint paths (Cashfree, Signzy, IDfy) are unconfirmed until sandbox onboarding.

## Open defects and follow-ups

- Browser click-through of every screen has not been done.
- iOS and macOS builds fail (Xcode packaging, old Pods targets). Web and debug APK builds pass.
- 7 of 11 PDF templates have not been rendered.
- Delivery-receipt webhooks are not handled.
- Flaky plugin cloud test: `plugin/tests/cloud.test.ts:54`.
- Orphan asset files (7, generator sources such as app icon layers and `logo_v`): kept, see `python3 tools/assets/check_assets.py`.
- Palette Option B undecided ([BRAND-COLORS.md](BRAND-COLORS.md)).
- Brand rating is not in the schema; the trust rating uses a neutral 70. `ctr` in brand reports is always 0 (APIs expose no click data).
- Scheduler cadence: in-process BullMQ schedulers (`SCHEDULER_MODE=internal`) and the infra platform cron differ; pick one source. Idempotent, but double runs waste quota.
- `hi.json` locale is a partial stub falling back to `en`.
- Pristacy is a commercial font; Great Vibes is the stand-in ([BRAND-ASSETS.md](BRAND-ASSETS.md)).

## External / business (blocks production)

- Meta Business Verification and App Review; Google OAuth verification for YouTube scopes.
- Razorpay/Cashfree activation, WhatsApp auth template, TRAI DLT registration, KYC vendor contract and DPA.
- CA sign-off on `INVOICE_MODEL`, TDS sections and s.393 ITA 2025.
- DPDP: grievance officer, privacy notice (en + hi), retention policy, processor DPAs, CERT-In contact ([RUNBOOK.md](RUNBOOK.md)).
- Google client IDs in `velvet_pitch_app/config/*.json`, Firebase files, Android release keystore, app-link files.
- Replace placeholder images and videos with final art ([MEDIA.md](MEDIA.md)).
