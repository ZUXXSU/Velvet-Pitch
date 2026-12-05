# Media wiring notes (web)

Added without touching existing frontend files: `frontend/packages/ui/src/videos.ts`, `frontend/packages/ui/src/components/velvet-video.tsx`, `frontend/packages/ui/src/components/__tests__/velvet-video.test.tsx`, and three poster ids in `frontend/packages/ui/src/images.ts` (posterLandingHowItWorks, posterCreatorIntro, posterBrandIntro). Video files are already in `frontend/apps/{brand,admin}/public/videos/`. Apply the edits below.

## 1. Export from the ui package

File `frontend/packages/ui/src/index.ts`, after the `ImageWithFallback` export line (line 52):
```ts
export { VelvetVideo, type VelvetVideoProps } from './components/velvet-video';
export { videos, videoSources, themedVideo, type VideoId, type VideoSources } from './videos';
```

## 2. Optional subpath export

File `frontend/packages/ui/package.json`, in `exports` after `"./images"`:
```json
"./videos": "./src/videos.ts",
```

## 3. Brand landing hero (light/dark loop)

File `frontend/apps/brand/src/app/page.tsx`, replace the `<ImageWithFallback src={images.webLandingHero} ... priority />` block at about line 120 with a theme-aware pair (CSS hides the inactive one):
```tsx
<VelvetVideo id="landingHeroLoop" priority className="absolute inset-0 dark:hidden" />
<VelvetVideo id="landingHeroLoopDark" priority className="absolute inset-0 hidden dark:block" />
```
Add `VelvetVideo` to the `@velvet/ui` import. Use the app's real dark selector if it is not the `dark:` variant (check `data-theme`).

## 4. Brand "How it works" section

File `frontend/apps/brand/src/app/page.tsx`, inside the how-it-works section container (aspect-video wrapper):
```tsx
<div className="relative aspect-video w-full overflow-hidden rounded-media">
  <VelvetVideo id="landingHowItWorks" loop={false} decorative={false} label="How Velvet Pitch works: post a campaign, creators apply, we approve and track, payouts" />
</div>
```
The component autoplays muted when on screen; for a click-to-play design pass the poster only and swap to the video on click.

## 5. Auth side panel

File `frontend/apps/brand/src/app/(auth)/layout.tsx`, line 16, replace the `ImageWithFallback ... images.webAuthPanel` with:
```tsx
<VelvetVideo id="authBrandLoop" priority className="absolute inset-0 dark:hidden" />
<VelvetVideo id="authBrandLoopDark" priority className="absolute inset-0 hidden dark:block" />
```

## 6. Admin login backdrop

File `frontend/apps/admin/src/app/(auth)/layout.tsx`, line 19, the `ImageWithFallback` using `themedImage('adminLoginBg', dark)` (a `dark` boolean already exists there):
```tsx
<VelvetVideo id={themedVideo('adminLoginLoop', 'adminLoginLoopDark', dark)} priority className="absolute inset-0" />
```
Import `VelvetVideo, themedVideo` from `@velvet/ui`.

## 7. Payout celebration (optional)

Where a payout success state renders `images.payoutSuccess`, use `<VelvetVideo id="payoutCelebration" loop={false} fit="contain" className="size-48" />`. The webm carries alpha; the mp4 is on solid pink `#FFD9EA` for Safari, so on Safari place it on a matching `bg-[#FFD9EA]` surface.

## Notes
- The component renders the poster image only when: the video errors, `prefers-reduced-motion: reduce`, or `navigator.connection.saveData` is true. It pauses via IntersectionObserver when offscreen. It is `aria-hidden` unless `decorative={false}`.
- The parent must give the wrapper a size (`absolute inset-0` or an aspect ratio); the video fills it with `object-cover`.
- Run only: `cd frontend/packages/ui && npx vitest run src/components/__tests__/velvet-video.test.tsx` (7 tests pass).
