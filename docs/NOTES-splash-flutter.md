# Flutter splash notes

- Widget: `VelvetSplashAnimation` (`lib/shared/splash/velvet_splash.dart`), one AnimationController, 4.0 s, painters DiscPainter, LogoStrokePainter, StarPopPainter, BurstPainter (back and front layers), WritingPainter, plus a tagline text.
- Timeline (seconds): disc pop 0-0.45; V stroke 0.35-1.0 then fill to 1.35; star pop 0.95-1.35; ornaments burst from the disc centre from 1.0 (stagger 0.05, 0.6 flight) then float and twinkle; disc glide up and shrink to 0.62 with light sweep 1.35-1.9; title written per glyph 1.7-3.1 (stagger 0.085, 0.45 draw, gradient fill fade), underline 2.95-3.35; tagline 3.0-3.6; final sparkle 3.3-3.75; hold to 4.0.
- Skip: tap. Reduced motion (MediaQuery.disableAnimations or app setting): final composition fades in over 600 ms.
- Navigation: SplashScreen does not navigate. The router redirect now waits for `splashGate` (`lib/core/router/splash_gate.dart`), which the splash finishes on completion or tap; resolveRedirect takes `splashDone` (default true).
- Data: `tools/splash/extract_paths.py` (fixed to read the filled paths, not the clipPath rectangles) writes `branding/splash_paths.json`; `tools/splash/generate_dart_paths.py` writes `lib/shared/splash/splash_paths.dart` and `splash_path_data.dart`.
- Ornament shapes were added to `ornaments.dart` (OrnamentKind, OrnamentShapes).
- Tagline is not BrandFont (a test restricts GreatVibes use); it uses the theme titleMedium italic.
- Title audit: "Velvet Pitch" was consistent in MaterialApp.title, Android label, iOS Info.plist, web index/manifest, UI strings. Only fix: macOS PRODUCT_NAME was `velvet_pitch_app`, now `Velvet Pitch` (asserted in velvet_brand_test). Code identifiers, package name, URL scheme and domains (velvetpitch) unchanged.
- Tests: `test/velvet_splash_test.dart`; `test/widget_test.dart` now checks for VelvetSplashAnimation instead of the text.
