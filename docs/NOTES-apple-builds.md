# Apple builds

- macOS: Xcode 27.2 supports deployment targets 12.0 and up. `macos/Podfile` platform, post_install `MACOSX_DEPLOYMENT_TARGET` for all pods, and the Runner project are 12.0. Entitlements gained `com.apple.security.network.client`.
- iOS simulator: Pods (Sentry SwiftCompile) failed building x86_64. `EXCLUDED_ARCHS[sdk=iphonesimulator*]=x86_64` is set in `ios/Podfile` post_install and `ios/Flutter/Debug.xcconfig` / `Release.xcconfig` (Apple silicon simulators).
- iOS 27 requires the UIScene lifecycle: without it the app exits at launch (black screen). Added `ios/Runner/SceneDelegate.swift`, `UIApplicationSceneManifest` in Info.plist, and `FlutterImplicitEngineDelegate` in AppDelegate.
- Debug build on the simulator takes about 10 s to show the first frame.
- `screencapture` from the agent shell is denied (no Screen Recording permission); the macOS app was verified running only.
