# Flutter test + build notes (velvet_pitch_app)

## Static analysis
- Before: 31 issues (2 errors, 8 warnings, 21 infos). After: 0 issues.
- Fixes: file_picker 13 static API, missing velvet palette import, RadioGroup migration, FCM onRegistered/register, unused refresh results, curly braces, const.

## Real bugs found and fixed
- AuthInterceptor deadlock: retrying a request through the same queued Dio hung for 30s whenever the retry itself failed. Retry now goes through the refresh Dio.
- Overflow in campaign card footer row and logo row on narrow widths.

## Velvet design system (CONTRACT section 14)
- AppThemeId.velvet is the default (old "velvet" look renamed `signature`); exact section 14 light and dark tokens, plus ink, gold, primaryGradient.
- widgets/blush renamed widgets/velvet; Blush* renamed Velvet*.
- PillButton gradient fill with gloss highlight and pink glow, pearl filter chips, sparkle and heart glyphs, SparkleDivider, glitter dots on GradientScaffold and splash, pink to lavender bar chart, PremiumRing pink to gold, AccentTitle italic accent word.
- Great Vibes via BrandFont.family (pubspec font family GreatVibes), used only by VelvetMonogram and VelvetWordmark (VelvetLogo). Headings Fraunces through google_fonts in the Velvet text theme, body Figtree.
- Display name Velvet Pitch on Android, iOS, web; iOS bundle id com.velvetpitch.app; iOS deployment target raised to 15.0.

## Tests (flutter test)
- models, api_client (fake HttpClientAdapter: error mapping, single-flight refresh, retry, expiry), session controller, mock repositories (paise), router redirect, Velvet theme AA and section 14 token values, Velvet widgets, brand/logo/ornaments, assets on disk and in pubspec, zero-comment scan, app boot widget tests (mock mode, both roles, stored sessions).
- Fixture gotchas: widget tests set MockDb ready under tester.runAsync, mock path_provider and sqflite channels for cached_network_image.

## Builds
- flutter build web --release --dart-define-from-file=config/dev.json: OK, served with python http.server, index, main.dart.js and GreatVibes font return 200, role picker assets requested in headless Chrome.
- flutter build apk --debug: OK.
- iOS simulator no-codesign: Dart and pods compile, Xcode 27 packaging step fails (Flutter.framework arch check, toolchain incompatibility). macOS desktop also fails on stale Pods deployment targets.
- API_BASE_URL is http://localhost:8090 in config/dev.json; Android emulator rewrites localhost to 10.0.2.2 in Env.
