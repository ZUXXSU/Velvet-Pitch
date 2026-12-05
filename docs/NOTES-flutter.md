> Historical note (written before the Velvet Pitch rename/test phase) — see [STATUS.md](STATUS.md).

# NOTES — Flutter (`velvet_pitch_app/`)

Status: implemented, **not verified** (per instruction: no `pub get` / analyze / build / test were run). First thing to do: `flutter pub get && flutter analyze && flutter test`.

## Run
```
flutter run --dart-define-from-file=config/dev.json        # real API at localhost:8080 (Android emulator → 10.0.2.2 automatically)
flutter run --dart-define-from-file=config/dev.json --dart-define=USE_MOCK=true   # dev-only offline UI demo (bundled assets/mock JSON)
flutter build appbundle --dart-define-from-file=config/prod.json
```
- `config/{dev,staging,prod}.json`: `APP_ENV, API_BASE_URL, WEB_BASE_URL, USE_MOCK=false, SENTRY_DSN`. `/v1` is appended automatically.
- `USE_MOCK` defaults to **false** (CONTRACT §11). Mock* repositories exist only as an explicit opt-in demo; never set in a shipped config.
- Android emulator: `localhost`/`127.0.0.1` hosts are rewritten to `10.0.2.2` at runtime. Physical device: `adb reverse tcp:8080 tcp:8080` + `--dart-define=API_KEEP_LOCALHOST=true`.

## Architecture
- `lib/core/config/env.dart` — compile-time env.
- `lib/core/network/` — `ApiClient` (dio), `AuthInterceptor` (QueuedInterceptor: bearer, single refresh on 401 via `POST auth/refresh`, replay; failure → session expired), `ApiException{status, code, message, details}` mapping CONTRACT error envelope + network/timeout.
- `lib/core/storage/token_store.dart` — flutter_secure_storage, in-memory mirror.
- `lib/core/models/` — all §2 DTOs as plain immutable classes with manual `fromJson/toJson` (no codegen; freezed/json_serializable/retrofit stay in pubspec for later). Extra client DTOs: `BrandProfile`, `BillingSummary`, `Team{members, invites}`, `PortfolioTemplate`, `Job`, `PresignedUpload`, `Paged<T>`, `ApplyResult`, drafts/patches.
- `lib/core/repositories/repositories.dart` — abstract repos per domain; `http_repositories.dart` (§3 paths); `mock/` (`MockDb` adapts old mockup JSON, rupees→paise, in-memory mutations).
- `lib/core/providers/` — `useMockProvider` (override in tests), repository providers, data `FutureProvider`s (all keyed on `currentUserIdProvider`), `SessionController` (restore on startup with min splash, OTP/password/MFA sign-in, logout clears tokens).
- `lib/core/router/` — go_router with auth redirect; `Routes` constants; deep links `/campaigns/:id`, `/applications/:id` redirect to the creator or brand screen by session kind.
- `lib/core/push/push_service.dart` — Firebase init guarded (no config → push disabled), permission + `POST me/devices`, token refresh, foreground snackbar with "View" deep link, tap-to-open.
- `lib/core/jobs/job_runner.dart` — PDF/export jobs: start → poll `GET jobs/:id` → Open/Share (share_plus).
- `lib/core/uploads/upload_helper.dart` — image_picker / file_picker → `POST uploads/presign` → PUT → key.

## Design (Blush, CONTRACT §6)
- `AppThemeId.blush` added and made default (`ThemeCatalog.defaultId`), exact light/dark tokens; Figtree is the default `TypoVariant` (others kept). `VelvetTokens` extended (gradient, glow, frost/solid/muted surfaces, chip, accent, live, nav, badge, shadowSoft, glassBlur) + `BlushPalette` resolver (`context.blush`) with fallbacks so Blush widgets work in every legacy theme.
- Widgets in `lib/shared/widgets/blush/`: GradientScaffold/BlushBackground, GlassCard (blur 24), CircleIconButton, PillButton, PillInput, SegmentedPills, FilterPills, CountBadge, LivePill, StatPill, FloatingPillNav, AvatarListTile, MediaCard, BlushHeader, VelvetImage (cached network + asset fallback). Common widgets restyled; CampaignCard/CreatorCard now typed.
- Shells use FloatingPillNav over GradientScaffold(extendBody); tab screens use transparent Scaffold + bottom padding `FloatingPillNav.reservedHeight`.

## Product rules applied
- Paid credits removed: `buy_credits.dart`, `payment_sheet.dart` deleted. Credits screen = free monthly allowance + history; apply sheet handles `INSUFFICIENT_CREDITS` ("resets on <date>") and `ALREADY_APPLIED`.
- Brand payments: "Pay on web" → `${WEB_BASE_URL}/billing/?invoice=<id>` via url_launcher. No Razorpay/Cashfree SDK in the app.
- Brand screens only consume `CreatorPublic` (no contact fields).
- CONTRACT §12: all comments removed from Dart (lib, test), pubspec, analysis_options, gradle/kotlin, XML, Podfile, gitignores.

## Platform
- Android: release signing from `android/key.properties` (`storeFile, storePassword, keyAlias, keyPassword`), debug fallback; minSdk 23, targetSdk 35; google-services plugin applied only if `app/google-services.json` exists; intent filters `velvetpitch://app/...` and `https://app.velvetpitch.in/{campaigns,applications}/…` (autoVerify → needs `/.well-known/assetlinks.json` on that host); POST_NOTIFICATIONS + CAMERA permissions; Blush launch colours.
- iOS: minimal `ios/` (Info.plist with URL scheme, FlutterDeepLinkingEnabled, camera/photo strings, remote-notification; AppDelegate.swift; Runner.entitlements with `applinks:app.velvetpitch.in`; Podfile iOS 15; Flutter xcconfigs). **No Xcode project yet** — run `flutter create --platforms=ios --org com.velvetpitch --project-name velvet_pitch_app .` (existing files are kept), set bundle id `com.velvetpitch.app`, add the entitlements file and `GoogleService-Info.plist`.
- Web: manifest/index rebranded "Velvet Pitch" with Blush colours. macOS bundle id → `com.velvetpitch.app`.

## Contract gaps / assumptions (for backend)
- Deep-link custom scheme form is `velvetpitch://app/<path>`; push payload `data.deepLink` should be an app path (`/campaigns/<id>`, `/applications/<id>`).
- `GET brand/team` assumed `{members: TeamMember[], invites: TeamInvite[]}` (bare array also accepted).
- `GET brand/profile` assumed `BrandProfile` (BrandSummary + gstin, website, about, campaignsCount); logo update via `PATCH brand/profile {logoKey}`.
- `GET brand/billing/summary` assumed `{spendMtdPaise, outstandingPaise, paidLifetimePaise, lastPaymentAt}`.
- `PATCH creator/profile` accepts `avatarKey`/`coverKey`; `POST creator/portfolio` accepts `coverKey`; `POST brand/campaigns` accepts `coverKey`.
- `POST creator/invoices` body `{brandName, campaignId?, amountPaise, applyGst, description?}`.
- `POST creator/rate-cards` `deliverables` sent as `string[]`.
- `POST creator/applications/:id/submissions` — app re-fetches the application afterwards.
- Brand applications `approve` vs `shortlist`: mock maps approve on `content_submitted` → `live`, else → `shortlisted`.
- Google Sign-In: `google_sign_in` v7 via `lib/core/auth/google_auth.dart` → `SessionController.signInWithGoogle` → `POST auth/google`. Set `GOOGLE_SERVER_CLIENT_ID` (web client id) and `GOOGLE_IOS_CLIENT_ID` in `config/*.json`, and replace `REPLACE_WITH_IOS_CLIENT_ID` in `ios/Runner/Info.plist` with the reversed iOS client id. Empty server id → button disabled with tooltip (mock mode always enabled).
- Blocked brands/creators and privacy (DPDP) endpoints are not wired in mobile yet.

## Known follow-ups
- `lib/shared/data/mock_repo.dart` is now unused; deleting it was blocked by the permission system. Delete it manually.
- Lucide icon names couldn't be checked offline (pub cache missing); `flutter analyze` will flag any that don't exist in lucide_icons_flutter 3.1.x.
- Some screens were written by sub-agents that stopped at a usage limit; the lead finished the rest. Review `flutter analyze` output across `lib/creator/**` and `lib/brand/**`.
- `RadioListTile.groupValue` (team role sheet) is deprecated in recent Flutter; it works but may warn.
