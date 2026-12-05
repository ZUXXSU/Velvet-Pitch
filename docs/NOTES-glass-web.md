# Liquid Velvet glass + motion (web)

Implements CONTRACT §16 for the brand web app and the admin console. Flutter is handled separately.

## Where things live

| Piece | Path |
|---|---|
| Glass, depth and motion tokens (CSS) | `frontend/packages/theme/src/glass.css` (imported by `frontend/packages/config/tailwind/preset.css` after `velvet.css`) |
| Same tokens for TS (durations, easings, spring curve, glass fills) | `frontend/packages/theme/src/tokens.ts` (`glass`, `motion`, `springCurve`, `compositeOver`) |
| Motion layer | `frontend/packages/ui/src/motion/` |
| Contrast tests for glass labels | `frontend/packages/theme/src/__tests__/contrast.test.ts` |
| Motion tests | `frontend/packages/ui/src/motion/__tests__/motion.test.tsx` |
| Landing hero (3D floating glass cards, parallax) | `frontend/apps/brand/src/features/landing/hero-stage.tsx` |

## Material rule

- Content cards are solid: `card-solid` (white in light, `#3A2040` in dark). `GlassCard` keeps its name for compatibility and now renders solid; `ContentCard` is an alias.
- Everything interactive or chrome uses glass: `glass` (clear, 0.28 white), `glass-strong` (0.62 white, used for nav, chips, secondary buttons and controls that sit on white cards), `glass-flat` (no blur, for glass nested in glass), `glass-rose` (primary, `rgba(184,29,105,.88)` light / `rgba(255,125,184,.45)` dark, white label), `glass-ink` (toasts, tooltips, selection bars), `glass-danger`, `glass-edge` (sheen + edge only, for tone-filled chips and badges).
- Edge = inset 1px top-left highlight + faint bottom-right + inner rose shadow + 1px outer hairline. Depth = `depth-0..3` (ambient + key + contact shadows), composed through `--edge`, `--depth` and `--focus-ring` so they never overwrite each other.
- The rose fill is darker than the spec's 0.55 tint because white on `rgba(214,39,127,.55)` over the light canvas is only 2.4 to 3.1:1. At 0.88 of `#B81D69` it is 5.1 to 5.3:1 on every light background (tested).
- Fallbacks: `@supports not (backdrop-filter)` and `prefers-reduced-transparency: reduce` switch to solid tinted fills, keeping edge and shadow.

## Motion layer (`@velvet/ui`)

- `MotionRoot` (mounted once in each app's providers): delegated pointer and keyboard handler for every button, link, tab, switch, menu item and `.press` element. Press = Web Animations API on the `scale`/`translate` properties (0.96 + 1px sink, 110 ms), release = CSS `linear()` spring (stiffness 520, damping 30, 420 ms, slight overshoot). Glass elements also get a radial light bloom at the pointer and a glint sweep (transform and opacity only, removed after ~560 ms). Enter/Space trigger the same press. `.tilt` elements tilt up to 3 degrees toward the mouse (fine pointers only, never on touch or reduced motion).
- Hooks and components: `usePress`, `useTilt`, `useInView`, `useReducedMotion`, `useScrolled`, `useSlidingIndicator`, `StaggerList`/`useStagger`, `CountUp`, `DrawCheck`, `SparkleBurst`, `PageTransition`.
- CSS utilities: `press` (hover lift −2px + stronger shadow, focus ring 2px rose with white offset), `glint`, `tilt`, `stagger-in` (fade + 8px rise, 40 ms step, capped at 8), `page-stagger`, `fade-up`, `fade-in`, `float-in`, `pop-in`, `chip-pop`, `shimmer`/`animate-shimmer` (transform-based sweep), `blur-up`, `draw-check`, `count-up`, `icon-3d` (embossed Lucide icons via layered drop shadows).

## Applied

- Components: PillButton (rose glass primary, clear glass secondary, glass trailing chip that turns on hover), CircleIconButton (glass, embossed icon), FilterChips (glass, pop on select), SegmentedPills (glass track + sliding solid thumb with spring), FloatingPillNav and desktop rail (glass, rose indicator slides between items), PageHeader (sticky variant turns glass and shrinks on scroll), Switch/Checkbox/Slider (glass, spring thumb, drawn check), inputs (solid field, glass chevron chip), StatusChip/TypeBadge/TrustBadge/CountBadge/LivePill/StatPill (glass pills), Avatar rings, StatTile (solid card, glass icon well, count-up), Sheet/Dialog (spring in, glass close button, handle and action bar), toasts (ink glass, success draws a check), ActionMenu (glass popover), DataTable (solid body, sheen header row, staggered rows, glass pagination), charts (glass tooltip, draw-in), EmptyState (illustration floats in, glass CTA), MediaCard (solid card, glass overlay pills, blur-up image), ThemeToggle (icon pops on switch).
- Apps: page transition (fade + 12px slide keyed by pathname, no remount) and section stagger on every page through `PageTransition`; staggered KPI rows and card grids on dashboard, campaigns, campaign detail, applicants, reports, billing, admin overview, payouts, reports, audit, integrations; sparkle burst on shortlist/approve; plus icons rotate 90 degrees on hover and 45 degrees while pressed; admin rail, drawer and top bar are glass; selection bars use ink glass.
- Landing: hero video sits in a 3D glass frame that tilts with the mouse; three floating glass cards (count-up applications, trust badge, rose "Shortlisted" pill) move on separate parallax depths with mouse and scroll; rose glass CTA band.

## Reduced motion

`prefers-reduced-motion: reduce` turns off stagger, float, pop, shimmer sweep, bursts, tilt, page slide (120 ms opacity only), chart animation and count-up (final value shown at once). The global rule in `velvet.css` still clamps any remaining CSS animation to 0.01 ms.

## Verification (2026-11-26)

- `tsc --noEmit`: theme, ui, brand, admin all 0 errors. ESLint: 0 errors (warnings unchanged, pre-existing).
- Vitest: theme 79, ui 54 (new motion tests: usePress pointer + Enter/Space, disabled, reduced-motion press/stagger/burst/count-up, StaggerList cap, SparkleBurst, CountUp helpers), api-client 20, web-auth 17, all pass. Contrast tests cover white on rose glass (light and dark, with sheen), ink on clear and strong glass, ink-glass toasts and the reduced-transparency fallbacks over every canvas background.
- E2E `node tools/e2e/run-all.mjs`: 49/49. The first full pass hit 3 page.goto/invite timeouts while the machine load average was above 20 (other projects' test runs); the three affected scripts re-run green at normal load with no selector or assertion changes.
- Playwright perf (1280px, Chrome): no long tasks (>50 ms) during the landing press, landing scroll + parallax, or dashboard tab switch and route changes; dashboard frame time avg 16.7 ms, worst 17 ms; landing avg 18.4 ms with one 200 ms gap coinciding with a synthetic wheel burst and no long task.
- Reduced motion (`emulateMedia reducedMotion: reduce`): 0 running animations after load, no press bloom element, no tilt applied while pressing.
- Screenshots: `.local/shots/glass/` (landing, login, dashboard, campaigns, campaign detail, wizard, applicants, settings, admin overview, admin creators at 390 and 1280, light and dark), plus `strip-press.png` and `strip-load-stagger.png`. No horizontal overflow at 390px.
