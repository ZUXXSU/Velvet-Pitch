# velvet_pitch_app

Velvet Pitch creator and brand app (Flutter 3.38, app id `com.velvetpitch.app`).

```bash
flutter pub get
flutter run --dart-define-from-file=config/dev.json
flutter analyze --no-pub
flutter test
flutter build web --release --dart-define-from-file=config/dev.json
```

- Themes: system, light, dark (default system). Brand font: Great Vibes.
- Animated splash (4.0 s, tap to skip): see `docs/NOTES-splash-flutter.md` in the repo root.
- Assets: `assets/images`, `assets/videos`, `assets/fonts`, identical to the web public folders; check with `python3 tools/assets/check_assets.py` from the repo root.
- Web and debug APK builds pass; iOS and macOS builds currently fail (see `docs/STATUS.md`).
