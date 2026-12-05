# Flutter "Liquid Velvet" glass + motion (CONTRACT §16)

## Tokens
- `lib/shared/theme/velvet_glass.dart`
  - `VelvetGlass.light` / `.dark` (`VelvetGlassStyle`): clear fill (white 28% / 12%), rose fill, solid fallbacks, edge gradient, hairline, inner shadow, ink, onRose, sheen, shadow stacks (ambient + key + contact; pressed; rose).
  - Blur 24 (range 20–28). Max 6 blur layers per screen (`maxBlurLayersPerScreen`).
  - `cardSurface()` returns solid white (light) or `#2E1830` (dark) for content cards.
  - Light rose glass is `#C01A6E` at 85%, not `#D6277F`. The contract colour at 55% fails AA for white labels over white or pink backdrops. `#C01A6E` at 85% scores at least 4.69:1 over pure white (contrast tests in `test/glass_test.dart`).
  - `VelvetMotion`: tap 110, hover 160, enter 220/320, page 360, reduced 120 ms, stagger 40 ms (max 8), shimmer 1.4 s, release/enter/exit curves, press spring (1/520/30), bouncy spring.
  - `SpringCurve` / `VelvetCurves` adapt the springs for implicit animations.

## Glass kit (`lib/shared/widgets/velvet/glass/`, exported from `velvet.dart`)
- **`glass_surface.dart`**
  - `GlassSurface` builds the material: clip, optional BackdropFilter, fill, sheen + inner-shadow + gradient-edge painter, layered shadows.
  - Tints: `clear` (the only one that blurs), `rose`, `frost` (solid pearl, no blur).
  - `GlassScope(lowEndGlass:)` or `MediaQuery.disableAnimations` switch every surface to the solid fallback.
  - Also here: `EmbossedIcon` (Lucide icon with highlight + shadow) and `GlassIconWell`.
- **`pressable.dart`**
  - Press: spring press to 0.96 + 1 px sink, glint sweep, radial bloom at the tap point, bouncy spring release.
  - Feedback: `HapticFeedback.selectionClick`. No Material ripple.
  - Web/desktop: hover lift −2 px and ≤3° tilt with perspective 1/600.
  - Keyboard (Enter/Space) via FocusableActionDetector, focus ring, Semantics (button / enabled / selected / onTap).
  - Reduced motion: opacity-only feedback within 120 ms.
- **`glass_buttons.dart`**: `GlassButton` (rose primary / clear secondary, compact, loading), `GlassIconButton`, `GlassChip` (pop 0.9→1.04→1), `GlassSegmented` (measured sliding thumb on a spring), `PopOnSelect`.
- **`glass_controls.dart`**: `GlassSwitch`/`GlassSwitchTile` (spring thumb), `GlassCheckbox` (draws its tick), `GlassRadio`, `GlassSliderThumb`, `GlassBadge`, `showGlassToast`, `GlassSheetHandle`, `showGlassSheet` (spring up), `GlassRefresh` (logo star ✦ twinkle while refreshing), `GlassFab` (45° turn), `GlassAppBar` (shrinks on scroll).
- **`motion.dart`**
  - Entrances: `StaggerIn` (fade + 8 px rise), `AutoStagger`.
  - Numbers and progress: `CountUp`, `CountUpText` (animates the number inside formatted strings such as ₹4,86,000 or 1.2K), `AnimatedProgress`.
  - Feedback: `DrawCheck`, `showSuccess` (DrawCheck overlay with a screen-reader announcement), `SparkleBurst`.
  - Loading and images: `ShimmerSkeleton` / `SkeletonList`, `BlurUpImage.frameBuilder` (fade + 1.02→1).
  - Navigation: `VelvetPageTransitionsBuilder` / `velvetPageTransition` (fade + 12 px slide).
  - All delays come from controller Intervals, not Timers, so tests stay deterministic.
  - `AutoStagger` sets each card's stagger index from its on-screen y at first layout, so every list and grid cascades without index plumbing. Nested cards skip it.

## How the screens got it
- **Existing widgets now render glass.** `PillButton`, `CircleIconButton`, `SegmentedPills`, `FilterPills`, `CountBadge`, `LivePill` (pulsing dot), `StatPill`, `FloatingPillNav` (glass ink pill with a sliding white indicator), `VelvetHeader` actions, `PillInput` trailing chip and `AvatarListTile` all draw glass now. Every creator, brand and shared screen inherits it.
- **Content cards stay solid.** `GlassCard` is the solid content card (white, or `#2E1830` in dark) with `AutoStagger` and a Pressable when tappable.
- **Theme (`app_theme.dart`, Velvet).**
  - Page transitions on every route; the router's `_fade` uses the same transition.
  - `NoSplash` instead of the Material ripple.
  - Glass-styled Filled/Outlined/IconButton, switch, slider thumb, checkbox, radio, snackbar, tooltip, popup menu, bottom sheet and dialog.
- **Screens.**
  - Replacements: RefreshIndicator → `GlassRefresh`; SwitchListTile → `GlassSwitchTile`; Checkbox → `GlassCheckbox`; `showSnack`/`showError` → glass toasts.
  - `showSuccess` (DrawCheck) after apply, content submit, KYC steps, invoice, profile save, team invites, invite accept, campaign submit, and "Request Velvet".
  - Count-ups on StatTiles, dashboard lifetime earnings, reports reach and credits balance. Bar charts grow in with a stagger. `LoadingView` is a shimmer skeleton.
- **Layout fixes found by the new overflow test.**
  - Reports and campaign-results grids use a fixed tile height.
  - StatPill labels ellipsize.
  - MiniBarChart labels stay on one line.
- **Not in the app.** There is no payment-return flow in the app (billing defers to web), and no heart/favourite toggle exists. `SparkleBurst` is ready for when one is added.

## Tests
- `test/glass_test.dart` covers:
  - Pressable: press 0.96, spring back, haptic, semantics, keyboard + focus ring, disabled, no InkWell.
  - Reduced motion: opacity only, no stagger translate, solid glass, no burst.
  - StaggerIn timing.
  - GlassSurface blur / fallback / `lowEndGlass`.
  - AA contrast of every glass label pair against the worst-case light and dark backdrops.
  - 300 GlassChips: bounded builds, idle after settle, zero blur.
- `test/glass_screens_test.dart` boots the app (mock) at 320 / 360 / 390 in light and dark. It visits every creator and brand tab and the role picker, and asserts no overflow and ≤6 hit-testable BackdropFilters.
- `velvet_widgets_test` and `velvet_brand_test` were updated to the glass contract.

## Screens
- `.local/shots/glass-flutter/` holds the 390×844 web captures from the mock build, light and dark, plus press and stagger frame strips (`strip-*`).
- To log in on the web mock build, set `location.hash` to `/creator/login`, type the identifier and any 6-digit OTP. Navigate with `location.hash`, because a reload drops the in-memory mock session.
