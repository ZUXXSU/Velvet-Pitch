# Web finish notes

## Media wiring
- ui exports VelvetVideo, videos, videoSources, themedVideo; package.json exports ./videos.
- Brand landing hero (light/dark pair), how-it-works video, brand auth panel, admin auth backdrop and billing payout celebration use VelvetVideo.
- VelvetVideo reads reduced-motion/saveData through useSyncExternalStore (lint clean). Verified: missing source and reduced motion both fall back to the poster.
- Static host: mime types video/mp4 and video/webm, Range returns 206, CSP has media-src 'self' blob: https:. /videos/* now gets the same long cache as /images/* (restart the API to apply).

## Overflow fixes
- GlassCard header wraps, PageHeader (start) title wraps up to 2 lines with title attr and actions wrap beneath, SegmentedPills compact under 360px, floating nav shrinks under 360px, settings profile and MFA actions wrap, overview and other single-column grids get grid-cols-1, creator email breaks.
- tools/shots/shoot.mjs: logs in once per app (cookie session), per-element overflow report (OVERFLOW=1, ROUTES filter), fixed /overview/ being treated as an id route, kyc view uses a creator id.

## OG image
generate_placeholders.py --og-only regenerates only brand/og_image.png (Flutter + both web public dirs). Meta og:image points at /images/brand/og_image.png.

## Not done
- No scroll-shadow added on tables (they already scroll via overflow-x-auto).
- Backend e2e not run (no assertions on static headers exist).
