# Velvet Pitch — Status (2026-11-25)

One-page state of the project. Product: Velvet Pitch (formerly Horus Collab). Design system: Velvet. The folder on disk is still `Horus Collab`.

## What is built

- Backend: NestJS API + BullMQ worker (core, marketplace, money, intel, admin, privacy), 221 API operations, 227 routes covered by a guard test. Single deployable that also serves both static web exports.
- Web: brand web at `/`, admin console at `/admin/`, 54 routes. Light and dark themes only, default light (storage key `velvet-theme-mode`). No splash; a small looping VelvetLoader replaces full-page spinners.
- Flutter app `velvet_pitch_app` (com.velvetpitch.app): system, light and dark themes (default system). Animated, code-drawn splash (4.0 s, tap to skip, reduced-motion fallback), see [NOTES-splash-flutter.md](NOTES-splash-flutter.md).
- Plugin emulators (`plugin/`): cloud, payments, social, messaging, push, kyc, console. Dual payment providers Razorpay and Cashfree, switchable by admin.
- Assets: 62 image ids (+7 generator source files, 69 files per location), 12 video slots (24 files per location), Great Vibes font. All locations identical, see [IMAGES.md](IMAGES.md), [MEDIA.md](MEDIA.md), [BRAND-ASSETS.md](BRAND-ASSETS.md).

- Media: all 62 image slots and 12 video slots have assets. 9 are your final photos (onboarding creator_1–3, brand_1–3, role_creator, role_brand, auth/creator_hero; prompts removed, see IMAGES.md "Final images supplied by you"); the rest are generated brand art from tools/brand-art in the Velvet Rose logo colours (branding/logo_colors.json). 49 prompts remain in IMAGE_PROMPTS.md for images you may still want to replace.
- Your 9 photos are large (1.3–2.3 MB each, PNG) — consider compressing before release.

## Verified (latest runs)

| Area | Result |
|---|---|
| Backend `tsc` | 0 errors |
| Backend unit / e2e / smoke / live flows | 105 / 44 / 76 / 12 pass |
| Frontend `tsc`, vitest, route probe | 0 errors, about 123 pass, 54 routes 200 |
| Flutter `analyze` / `test` | 0 issues / 263 pass |
| Flutter builds | web release OK, debug APK OK |
| Plugin tests | 88 pass |
| `tools/assets/check_assets.py` | 0 failures (62 images, 12 videos, 6 font locations) |
| `tools/docs/check_links.py` | 0 broken |

## Not verified

- Browser click-through of every screen (only route probes and scripted flows).
- iOS and macOS builds: FAIL (Xcode packaging, old Pods targets).
- Docker compose, gateway, floci, OpenTofu stacks, cloud deploys: cannot run here.
- Real Razorpay, Cashfree, Meta, Google, KYC, SMS/WhatsApp providers.
- 7 of 11 PDF templates have not been rendered.
- Delivery-receipt webhooks not implemented.
- Flaky plugin cloud test (`plugin/tests/cloud.test.ts:54`).

## How to run each suite

```bash
export NVM_DIR=/Volumes/KRYPTIX/.nvm; . "$NVM_DIR/nvm.sh"; nvm use 24
cd backend && pnpm exec tsc --noEmit && pnpm test && pnpm test:e2e
node tools/smoke-backend.mjs
node tools/flows-backend.mjs
pnpm -r typecheck && pnpm -r test
cd velvet_pitch_app && flutter analyze --no-pub && flutter test
pnpm -C plugin test
python3 tools/assets/check_assets.py
python3 tools/docs/check_links.py
```

The smoke and flow scripts need the API and worker running (see [README.md](../README.md)).

## Open decisions

1. Delete the old build folder and the unused old `velvet` database.
2. Rename the root folder from `Horus Collab` to `Velvet Pitch`.
3. Palette Option B ([BRAND-COLORS.md](BRAND-COLORS.md)).
5. Fix iOS and macOS builds.
6. Buy the Pristacy font licence or keep Great Vibes ([BRAND-ASSETS.md](BRAND-ASSETS.md)).
7. Orphan asset files (7 images, listed by `check_assets.py`): keep or delete. They are generator sources (app icon layers, `logo_v`, `logo_mark.svg`) not referenced by constants.
