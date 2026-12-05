# Velvet Pitch — Media Guide (images and videos)

The ONE guide for every static image and every video: where it lives, its ratio and size, how to replace it, and a copy-ready generation prompt. Per-image prompts live in [IMAGES.md](IMAGES.md) (linked from the index below); the full video brief is section 3 here. Art direction follows CONTRACT §14 (Velvet palette, girly pink coquette, Great Vibes brand font).

## 1. Folder map

| Kind | Flutter app | Brand web | Admin web | URL / constant |
|---|---|---|---|---|
| Images | `velvet_pitch_app/assets/images/<path>` | `frontend/apps/brand/public/images/<path>` | `frontend/apps/admin/public/images/<path>` | `/images/<path>`, `AppImages.<id>`, `images.<id>` |
| Videos | `velvet_pitch_app/assets/videos/<path>.mp4` + `.webm` | `frontend/apps/brand/public/videos/<path>.mp4` + `.webm` | `frontend/apps/admin/public/videos/<path>.mp4` + `.webm` | `/videos/<path>.mp4`, `AppVideos.<id>`, `videos.<id>` |
| Fonts | `velvet_pitch_app/assets/fonts/GreatVibes-Regular.ttf` | `public/fonts/` | `public/fonts/` | `tools/fonts/` is the generator copy |

Paths mirror exactly: a file at `images/auth/web_auth_panel.png` in Flutter is `images/auth/web_auth_panel.png` in both web apps; a file at `videos/brand/splash_logo_reveal.mp4` is the same relative path everywhere. Each video id has two files (mp4 for Flutter and Safari, webm for modern browsers); the web component lists webm first and falls back to mp4. Flutter plays the mp4 only (the webm copy is kept so the three folders are identical).

Constants: `velvet_pitch_app/lib/shared/assets/app_images.dart` and `app_videos.dart`; web `frontend/packages/ui/src/images.ts` and `videos.ts`. Web base path (`NEXT_PUBLIC_BASE_PATH`) is applied by `withBasePath`.

### Replace an asset
1. Make the final file at the exact px size (or larger at the same ratio, then downscale) and the same relative path and file name (images: `.png`; videos: `.mp4` and `.webm`).
2. Copy it into all three locations (Flutter, brand `public`, admin `public`). One-liner for a video: `for d in velvet_pitch_app/assets frontend/apps/brand/public frontend/apps/admin/public; do cp out.mp4 out.webm "$d/videos/<dir>/"; done`.
3. Flutter: hot restart (Shift+R in `flutter run`); hot reload does NOT pick up changed assets. If a new video or poster still looks old, stop and run `flutter run` again.
4. Web: rebuild with `node tools/build-web.mjs`, then hard-refresh (Cmd+Shift+R). Purge the CDN for `/images/*` and `/videos/*` if one is in front, and keep file names unchanged; add `?v=2` to the constant only if you must bust a long-lived cache.
5. Restore placeholders: `python3 tools/images/generate_placeholders.py` (all images and icons) and `python3 tools/videos/generate_placeholder_videos.py [id ...]` (all or listed videos). Verify videos with `python3 tools/videos/check_placeholder_videos.py`.

Videos are optional at runtime: if a file is missing, fails to decode, the user prefers reduced motion, or (web) data saver is on, the poster image is shown instead. Never ship a video without its poster.

## 2. Global video specs

- Frame rate 24 fps, no audio track (`-an`), square pixels, no letterboxing.
- Containers: mp4 (H.264 High, yuv420p, `+faststart`) and webm (VP9). Alpha only for payoutCelebration (webm yuva420p).
- Palette: light bg `#FFB3D1` → `#FFDDEB` → `#EFE2FF`; dark `#2B0E24` → `#1B0D26` → `#140B2A`; primary `#FF4D9D` → `#D6277F`; lavender `#B79CFF`; gold `#F2C46D`; ink `#3A0F2E`.
- Look: pink coquette, satin ribbons, bows, velvet, pearls, glitter, soft 3D clay hearts; airy daylight (light) or luxe after-dark glow (dark).
- Never bake text, logos or the wordmark into loops and backdrops. The only exception is splashLogoReveal, which must be typeset with the Great Vibes font file.
- Keep the central 50 to 60 percent of backdrops calm for UI overlays; keep motion slow so text on top stays readable.

## 3. Video brief

Shared negative prompt (append to every video):
```
text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness
```

Seamless-loop wording used in the loop prompts: `Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end.`

### landingHeroLoop
- **Paths:** Flutter `velvet_pitch_app/assets/videos/marketing/landing_hero_loop.mp4` + `.webm`, Web `/videos/marketing/landing_hero_loop.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 16:9, 1920×1080. **Duration:** 8 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 3 MB mp4, ≤ 3 MB webm.
- **Poster:** `webLandingHero` (existing image).
- **Used in:** Brand web landing page hero backdrop (light theme), behind the headline and CTA.
```
Abstract dreamy backdrop loop, a pink gradient #FFB3D1 into #FFDDEB into lavender #EFE2FF fills the frame, a soft pink glow #FF5FA2 breathes slowly in the top-left corner and a lavender bloom #B79CFF drifts in the bottom-right, fine glitter dots and gold #F2C46D four-point sparkles float upward in slow parallax, a few soft 3D clay hearts, satin bows and pearls bob gently near the edges, a satin ribbon swirl undulates slowly, centre of frame kept calm and empty for headline overlay, pink coquette aesthetic, velvet texture, airy daylight. Camera: locked off, tiny slow push-in of 2 percent. Mood: dreamy, glamorous, soft. Motion: slow, floating, 1 to 2 elements moving at a time. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 16:9, 8 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Generate 9 s and use the loop crossfade command to land on exactly 8 s.

### landingHeroLoopDark
- **Paths:** Flutter `velvet_pitch_app/assets/videos/marketing/landing_hero_loop_dark.mp4` + `.webm`, Web `/videos/marketing/landing_hero_loop_dark.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 16:9, 1920×1080. **Duration:** 8 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 3 MB mp4, ≤ 3 MB webm.
- **Poster:** `webLandingHeroDark` (existing image).
- **Used in:** Brand web landing page hero backdrop (dark theme).
```
Abstract night-time backdrop loop, deep plum gradient #2B0E24 into #1B0D26 into midnight violet #140B2A, a pink glow #FF5FA2 at 22 percent opacity pulses slowly top-left and a violet bloom #6B4FD0 drifts bottom-right, fine pink-white glitter dots #FFD0E6 and gold #F7D488 four-point sparkles float upward in slow parallax, glossy 3D clay hearts, bows and pearls catch soft rim light, a satin ribbon swirl undulates slowly, centre of frame calm and empty for headline overlay, pink coquette aesthetic after dark, velvet texture. Camera: locked off, tiny slow push-in of 2 percent. Mood: luxe, moody, soft. Motion: slow, floating. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 16:9, 8 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Same choreography as landingHeroLoop so the theme toggle does not jump.

### landingHowItWorks
- **Paths:** Flutter `velvet_pitch_app/assets/videos/marketing/how_it_works.mp4` + `.webm`, Web `/videos/marketing/how_it_works.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 16:9, 1920×1080. **Duration:** 30–40 s (placeholder 34 s). **FPS:** 24. **Loop:** no. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 8 MB mp4, ≤ 6 MB webm.
- **Poster:** `posterLandingHowItWorks` (new image).
- **Used in:** Landing page "How it works" section (click to play, poster until then). Four scenes of about 8 to 9 seconds.
```
Four-scene explainer in a soft pink 3D clay motion-graphics style, pastel pink #FFB3D1 to lavender #EFE2FF backgrounds with glitter and gold #F2C46D sparkles. Scene 1 (0 to 9 s): a brand marketer's hand pins a glossy clay campaign card with a heart badge onto a floating glass board, ribbons unfurl around it. Scene 2 (9 to 18 s): a stream of small clay avatar bubbles of diverse creators fly in and tap apply hearts onto the card, the card glows pink. Scene 3 (18 to 27 s): a glass shield with a check mark #17B26A stamps the card as approved while a thin pink progress line and tiny rising bar chart track results, a velvet bow ties the corner. Scene 4 (27 to 34 s): gold clay coins and a pink wallet pop open, coins arc into the wallet with sparkle trails, ending on a calm happy wallet glow. Camera: gentle slow dolly and parallax between scenes, soft whip-pan transitions with pink glitter wipes. Lighting: soft top-left softbox, airy daylight. Mood: friendly, trustworthy, glam. Motion: smooth ease-in-out, nothing frantic. Aspect ratio 16:9, 34 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Produce the four scenes as four 8 to 9 s clips if the tool caps duration, then join with the concat command. UI captions are rendered by the page, never in the video.

### authBrandLoop
- **Paths:** Flutter `velvet_pitch_app/assets/videos/auth/brand_loop.mp4` + `.webm`, Web `/videos/auth/brand_loop.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 3:4, 1200×1600. **Duration:** 6 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 2.5 MB mp4, ≤ 2.5 MB webm.
- **Poster:** `webAuthPanel` (existing image).
- **Used in:** Brand and admin web auth side panel (light theme), beside the sign-in form.
```
Vertical dreamy backdrop loop, soft pink #FFB3D1 to lavender #EFE2FF gradient, glossy 3D clay hearts, satin bows and pearls drift slowly upward like champagne bubbles in layered parallax, glitter dots and gold #F2C46D four-point sparkles twinkle, a satin ribbon waves gently along the left edge, the centre 50 percent calm and empty, pink coquette aesthetic, velvet texture, soft top-left light. Camera: locked off. Mood: warm, welcoming, calm. Motion: slow floating. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 3:4, 6 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`

### authBrandLoopDark
- **Paths:** Flutter `velvet_pitch_app/assets/videos/auth/brand_loop_dark.mp4` + `.webm`, Web `/videos/auth/brand_loop_dark.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 3:4, 1200×1600. **Duration:** 6 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 2.5 MB mp4, ≤ 2.5 MB webm.
- **Poster:** `webAuthPanelDark` (existing image).
- **Used in:** Brand and admin web auth side panel (dark theme).
```
Vertical night backdrop loop, plum gradient #2B0E24 into #1B0D26 into #140B2A, glossy 3D clay hearts, bows and pearls with soft pink rim light drift slowly upward in layered parallax, pink-white glitter #FFD0E6 and gold #F7D488 sparkles twinkle, a satin ribbon waves along the left edge, the centre 50 percent calm and empty, pink coquette aesthetic after dark. Camera: locked off. Mood: luxe, calm. Motion: slow floating. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 3:4, 6 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`

### adminLoginLoop
- **Paths:** Flutter `velvet_pitch_app/assets/videos/auth/admin_login_loop.mp4` + `.webm`, Web `/videos/auth/admin_login_loop.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 16:9, 1920×1080. **Duration:** 8 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 3 MB mp4, ≤ 3 MB webm.
- **Poster:** `adminLoginBg` (existing image).
- **Used in:** Admin web login page full-bleed backdrop (light theme).
```
Abstract calm control-room backdrop loop in pink coquette style, pink #FFB3D1 to #FFDDEB to lavender #EFE2FF gradient, very slow drifting soft glows #FF5FA2 and #B79CFF, faint glitter dots and a few gold #F2C46D sparkles twinkling, a handful of translucent glass hearts and bows floating at the far edges only, the central 60 percent kept clean and low contrast for the login card, subtle and professional rather than playful. Camera: locked off. Mood: calm, secure, polished. Motion: very slow. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 16:9, 8 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`

### adminLoginLoopDark
- **Paths:** Flutter `velvet_pitch_app/assets/videos/auth/admin_login_loop_dark.mp4` + `.webm`, Web `/videos/auth/admin_login_loop_dark.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 16:9, 1920×1080. **Duration:** 8 s. **FPS:** 24. **Loop:** yes. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 3 MB mp4, ≤ 3 MB webm.
- **Poster:** `adminLoginBgDark` (existing image).
- **Used in:** Admin web login page full-bleed backdrop (dark theme).
```
Abstract calm night control-room backdrop loop, plum #2B0E24 to #1B0D26 to #140B2A gradient, very slow drifting glows #FF5FA2 at 20 percent and #6B4FD0, faint pink-white glitter and a few gold #F7D488 sparkles, translucent glass hearts and bows at the far edges only, the central 60 percent clean and low contrast for the login card, subtle and professional. Camera: locked off. Mood: secure, polished. Motion: very slow. Seamless loop: the last frame must flow into the first frame with no visible cut, every moving element returns to its starting position, constant camera speed, no fade in or out, no new elements entering at the end. Aspect ratio 16:9, 8 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`

### creatorIntro
- **Paths:** Flutter `velvet_pitch_app/assets/videos/onboarding/creator_intro.mp4` + `.webm`, Web `/videos/onboarding/creator_intro.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 9:16, 1080×1920. **Duration:** 12 s. **FPS:** 24. **Loop:** no. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 4 MB mp4, ≤ 3 MB webm.
- **Poster:** `posterCreatorIntro` (new image).
- **Used in:** Flutter creator welcome screen hero (muted autoplay behind the headline), also usable on web.
```
Vertical lifestyle video, a young Indian woman creator in her 20s in a pastel pink studio films a vlog on a phone on a small gimbal, then checks the phone and smiles as a notification glow appears, soft ring light, satin ribbons and a bow garland, a bouquet and a coffee on the desk, rose petals drift in the air, gold sparkles catch the light. Camera: handheld-smooth 50mm, slow push-in then gentle drift right, shallow depth of field f/2. Lighting: bright airy daylight, softbox from top-left, pink #FFB3D1 and lavender #B79CFF fill. Mood: joyful, empowered, glam, authentic. Motion: natural, gentle, 24 fps cinematic, top and bottom thirds calm for UI overlay. Aspect ratio 9:16, 12 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Diverse Indian creators, no recognisable celebrities. Ends on a calm frame so it can hold.

### brandIntro
- **Paths:** Flutter `velvet_pitch_app/assets/videos/onboarding/brand_intro.mp4` + `.webm`, Web `/videos/onboarding/brand_intro.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 9:16, 1080×1920. **Duration:** 12 s. **FPS:** 24. **Loop:** no. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 4 MB mp4, ≤ 3 MB webm.
- **Poster:** `posterBrandIntro` (new image).
- **Used in:** Flutter brand welcome screen hero, also usable on web.
```
Vertical lifestyle video, two Indian brand marketers in their 30s in a bright pastel pink office review a campaign board on a tablet, nod and high-five as creator thumbnails and a rising results graph appear on the screen, gift boxes with satin ribbon and fresh flowers on the desk, pearls and glitter in the air, gold sparkles. Camera: smooth 50mm slow push-in then gentle drift left, shallow depth of field f/2.8. Lighting: bright airy daylight, softbox from top-left, pink #FFB3D1 and lavender #B79CFF fill. Mood: confident, organised, glam. Motion: natural, gentle, 24 fps, top and bottom thirds calm for UI overlay. Aspect ratio 9:16, 12 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Screen content on the tablet must be abstract shapes, not readable UI.

> **Update:** the Flutter splash is now code-animated (`lib/shared/splash/velvet_splash.dart`, vector paths in `splash_paths.dart`). `splashLogoReveal` and `splashLogoRevealDark` are optional and unused by the Flutter splash; the files and `AppVideos` constants are kept.

### splashLogoReveal
- **Paths:** Flutter `velvet_pitch_app/assets/videos/brand/splash_logo_reveal.mp4` + `.webm`, Web `/videos/brand/splash_logo_reveal.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 9:19.5, 1290×2796. **Duration:** 3 s. **FPS:** 24. **Loop:** no (holds last frame). **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 1.5 MB mp4, ≤ 1.5 MB webm.
- **Poster:** `splashBg` (existing image).
- **Used in:** unused (the Flutter splash is code-animated; the web has no splash).
```
Vertical logo reveal on a soft pink gradient #FFB3D1 to #FFDDEB to lavender #EFE2FF with glitter dots. The supplied round magenta #FF40FF logo icon with a white cursive V (Logo.icon) pops in with a gentle overshoot, then the cursive wordmark Velvet Pitch in Great Vibes calligraphy, gradient berry #B3125F to pink #FF4D9D, is written on from left to right as if drawn by a pen, a gold #F2C46D sparkle pops at its end and a burst of tiny sparkles and pearls twinkles around it, then everything settles and holds still on the final logo frame for the last 0.5 seconds. Camera: locked off. Mood: glamorous, delightful, quick. Aspect ratio 9:19.5, 3 seconds, 24 fps, no other text, no extra logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Prefer building this in After Effects / Rive / Lottie-to-video with the real font file (tools/fonts/GreatVibes-Regular.ttf); text-to-video tools garble lettering. The final frame must match the supplied logoMark (Logo.icon) + the Great Vibes wordmark.

### splashLogoRevealDark
- **Paths:** Flutter `velvet_pitch_app/assets/videos/brand/splash_logo_reveal_dark.mp4` + `.webm`, Web `/videos/brand/splash_logo_reveal_dark.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 9:19.5, 1290×2796. **Duration:** 3 s. **FPS:** 24. **Loop:** no (holds last frame). **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9. **Max size:** ≤ 1.5 MB mp4, ≤ 1.5 MB webm.
- **Poster:** `splashBgDark` (existing image).
- **Used in:** unused (see above).
```
Vertical logo reveal on a plum gradient #2B0E24 to #1B0D26 to #140B2A with pink-white glitter. The supplied round magenta #FF40FF logo icon with a white cursive V (Logo.icon) and a soft white ring pops in with a gentle overshoot, then the cursive wordmark Velvet Pitch in Great Vibes calligraphy, gradient white #FFFFFF to blush #FFC2DD, is written on from left to right, a gold #F7D488 sparkle pops at its end with a burst of tiny sparkles, then everything settles and holds still on the final logo frame for the last 0.5 seconds. Camera: locked off. Mood: luxe, glamorous. Aspect ratio 9:19.5, 3 seconds, 24 fps, no other text, no extra logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Same timing as the light version.

### payoutCelebration
- **Paths:** Flutter `velvet_pitch_app/assets/videos/illustrations/payout_celebration.mp4` + `.webm`, Web `/videos/illustrations/payout_celebration.mp4` + `.webm` (brand and admin `public/videos/`)
- **Ratio / px:** 1:1, 800×800. **Duration:** 3 s. **FPS:** 24. **Loop:** no. **Audio:** none.
- **Codecs:** mp4 H.264 yuv420p faststart, webm VP9 with alpha (yuva420p). **Max size:** ≤ 700 KB mp4, ≤ 900 KB webm.
- **Poster:** `payoutSuccess` (existing image).
- **Used in:** Payout success sheet and web payout confirmation, over the card surface. Alpha webm plus mp4 on solid pink #FFD9EA.
```
Isolated soft 3D clay celebration on a flat solid pink #FFD9EA background (to be keyed out) or true transparency: a glossy pink heart-shaped wallet pops up with a bounce, gold #F2C46D clay coins arc in and drop inside with a sparkle each, a satin bow wiggles on top, pastel confetti hearts and four-point sparkles burst out and fall softly, then the wallet settles with one slow pulse. Camera: locked off, centred, 20 percent margin all around. Lighting: soft top-left softbox, matte clay. Mood: joyful, rewarding. Aspect ratio 1:1, 3 seconds, 24 fps, no text, no logos, no watermark.
```
Negative: `text, letters, words, subtitles, captions, numbers, typography, logo, brand name, watermark, UI elements, buttons, frames, borders, flicker, strobing, jump cuts, morphing faces, deformed hands, extra fingers, distorted faces, melting objects, camera shake, lens dirt, harsh shadows, neon, oversaturated, muddy colors, cluttered background, low resolution, blurry, compression artifacts, stock-footage cheesiness`
Note: Export the webm with alpha (yuva420p); export the mp4 flattened on #FFD9EA. See the alpha command below.

## 4. Turning generated clips into the exact files

Assume `in.mp4` is the raw generated clip. Replace `W:H`, `D` and file names per slot.

### Scale, 24 fps, H.264 mp4 (CRF 23, faststart)
```
ffmpeg -i in.mp4 -an -vf "scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,fps=24,format=yuv420p" -c:v libx264 -preset slow -crf 23 -profile:v high -movflags +faststart out.mp4
```
If the file is over its size target raise CRF in steps of 2 (25, 27, 29) or add `-maxrate 1200k -bufsize 2400k`.

### VP9 webm
```
ffmpeg -i in.mp4 -an -vf "scale=1920:1080:force_original_aspect_ratio=increase:flags=lanczos,crop=1920:1080,fps=24,format=yuv420p" -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -deadline good -cpu-used 2 out.webm
```
Better quality, two passes: run the same command twice with `-pass 1 -f null /dev/null` first and `-pass 2 out.webm` second.

### webm with alpha (payoutCelebration) and flattened mp4
```
ffmpeg -i in_alpha.mov -an -vf "scale=800:800,fps=24,format=yuva420p" -c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 -b:v 0 -crf 34 payout_celebration.webm
ffmpeg -f lavfi -i color=c=0xFFD9EA:s=800x800:r=24 -i in_alpha.mov -an -filter_complex "[1:v]scale=800:800,fps=24,format=rgba[fg];[0:v][fg]overlay=shortest=1,format=yuv420p" -c:v libx264 -crf 23 -movflags +faststart payout_celebration.mp4
```
If the generator cannot output alpha, generate on flat `#FFD9EA`, key it with `-vf "colorkey=0xFFD9EA:0.12:0.05,format=yuva420p"` for the webm, and use the original for the mp4.

### Poster (first good frame, or the final frame for splash)
```
ffmpeg -ss 0.5 -i out.mp4 -frames:v 1 -vf "scale=1920:1080" poster.png
ffmpeg -sseof -0.1 -i out.mp4 -frames:v 1 poster_last.png
```
Save the poster over its image id file (see each video's Poster line) in all three image folders.

### Seamless loop by crossfade
Generate `D + 1` seconds (for an 8 s loop make 9 s). The last second is cross-faded into the first second, so the wrap point is invisible:
```
ffmpeg -i raw9.mp4 -an -filter_complex "[0:v]trim=0:1,setpts=PTS-STARTPTS[head];[0:v]trim=8:9,setpts=PTS-STARTPTS[tail];[tail][head]xfade=transition=fade:duration=1:offset=0[blend];[0:v]trim=1:8,setpts=PTS-STARTPTS[mid];[blend][mid]concat=n=2:v=1:a=0[v]" -map "[v]" loop8.mp4
```
For a 6 s loop use `trim=5:6` for the tail and `trim=1:5` for the middle on a 7 s source. Then encode with the mp4 and webm commands above.

### Join scenes (landingHowItWorks)
```
printf "file 's1.mp4'\nfile 's2.mp4'\nfile 's3.mp4'\nfile 's4.mp4'\n" > list.txt
ffmpeg -f concat -safe 0 -i list.txt -c copy joined.mp4
```
All scene clips must share resolution, fps and codec before using `-c copy`; otherwise re-encode with the mp4 command.

### Trim to an exact duration
```
ffmpeg -i in.mp4 -t 12 -an -c:v libx264 -crf 23 -movflags +faststart out.mp4
```

### Size targets and check
| Slot type | mp4 | webm |
|---|---|---|
| Hero and auth loops (8 s / 6 s) | ≤ 3 MB | ≤ 3 MB |
| How it works (30–40 s) | ≤ 8 MB | ≤ 6 MB |
| Intros (12 s, 9:16) | ≤ 4 MB | ≤ 3 MB |
| Splash reveal (3 s) | ≤ 1.5 MB | ≤ 1.5 MB |
| Payout celebration (3 s) | ≤ 700 KB | ≤ 900 KB |

Placeholders are all under 2 MB each. Inspect a file: `ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate:format=duration,size -of default=nw=1 out.mp4`.

## 5. Index of every asset

### Videos (12 slots, 24 files per location; verified by `python3 tools/assets/check_assets.py`)
| id | path | ratio | px | duration |
|---|---|---|---|---|
| landingHeroLoop | videos/marketing/landing_hero_loop.mp4 / .webm | 16:9 | 1920×1080 | 8 s |
| landingHeroLoopDark | videos/marketing/landing_hero_loop_dark.mp4 / .webm | 16:9 | 1920×1080 | 8 s |
| landingHowItWorks | videos/marketing/how_it_works.mp4 / .webm | 16:9 | 1920×1080 | 30–40 s (placeholder 34 s) |
| authBrandLoop | videos/auth/brand_loop.mp4 / .webm | 3:4 | 1200×1600 | 6 s |
| authBrandLoopDark | videos/auth/brand_loop_dark.mp4 / .webm | 3:4 | 1200×1600 | 6 s |
| adminLoginLoop | videos/auth/admin_login_loop.mp4 / .webm | 16:9 | 1920×1080 | 8 s |
| adminLoginLoopDark | videos/auth/admin_login_loop_dark.mp4 / .webm | 16:9 | 1920×1080 | 8 s |
| creatorIntro | videos/onboarding/creator_intro.mp4 / .webm | 9:16 | 1080×1920 | 12 s |
| brandIntro | videos/onboarding/brand_intro.mp4 / .webm | 9:16 | 1080×1920 | 12 s |
| splashLogoReveal | videos/brand/splash_logo_reveal.mp4 / .webm | 9:19.5 | 1290×2796 | 3 s |
| splashLogoRevealDark | videos/brand/splash_logo_reveal_dark.mp4 / .webm | 9:19.5 | 1290×2796 | 3 s |
| payoutCelebration | videos/illustrations/payout_celebration.mp4 / .webm | 1:1 | 800×800 | 3 s |

Posters: landingHeroLoop(+Dark) → webLandingHero(+Dark); landingHowItWorks → posterLandingHowItWorks; authBrandLoop(+Dark) → webAuthPanel(+Dark); adminLoginLoop(+Dark) → adminLoginBg(+Dark); creatorIntro → posterCreatorIntro; brandIntro → posterBrandIntro; splashLogoReveal(+Dark) → splashBg(+Dark); payoutCelebration → payoutSuccess.

### Images (62)
| id | path | ratio | px | prompt |
|---|---|---|---|---|
| logoMark | images/brand/logo_mark.png | 1:1 | 1024×1024 | [prompt](IMAGES.md#supplied-by-you-logoicon) |
| logoMarkDark | images/brand/logo_mark_dark.png | 1:1 | 1024×1024 | [prompt](IMAGES.md#supplied-by-you-logoicon) |
| logoWordmark | images/brand/logo_wordmark.png | 4:1 | 1600×400 | [prompt](IMAGES.md#supplied-by-you-logoicon) |
| logoWordmarkLight | images/brand/logo_wordmark_light.png | 4:1 | 1600×400 | [prompt](IMAGES.md#supplied-by-you-logoicon) |
| splashBg | images/brand/splash_bg.png | 9:19.5 | 1290×2796 | [prompt](IMAGES.md#splashbg) |
| splashBgDark | images/brand/splash_bg_dark.png | 9:19.5 | 1290×2796 | [prompt](IMAGES.md#splashbgdark) |
| ogImage | images/brand/og_image.png | 1.91:1 | 1200×630 | [prompt](IMAGES.md#ogimage) |
| onboardCreator1 | images/onboarding/creator_1.png | 4:5 | 1080×1350 | final (supplied by you) |
| onboardCreator2 | images/onboarding/creator_2.png | 4:5 | 1080×1350 | final (supplied by you) |
| onboardCreator3 | images/onboarding/creator_3.png | 4:5 | 1080×1350 | final (supplied by you) |
| onboardBrand1 | images/onboarding/brand_1.png | 4:5 | 1080×1350 | final (supplied by you) |
| onboardBrand2 | images/onboarding/brand_2.png | 4:5 | 1080×1350 | final (supplied by you) |
| onboardBrand3 | images/onboarding/brand_3.png | 4:5 | 1080×1350 | final (supplied by you) |
| roleCreator | images/onboarding/role_creator.png | 3:2 | 1200×800 | final (supplied by you) |
| roleBrand | images/onboarding/role_brand.png | 3:2 | 1200×800 | final (supplied by you) |
| authCreatorHero | images/auth/creator_hero.png | 4:3 | 1600×1200 | final (supplied by you) |
| authBrandHero | images/auth/brand_hero.png | 4:3 | 1600×1200 | [prompt](IMAGES.md#authbrandhero) |
| webAuthPanel | images/auth/web_auth_panel.png | 3:4 | 1200×1600 | [prompt](IMAGES.md#webauthpanel) |
| webAuthPanelDark | images/auth/web_auth_panel_dark.png | 3:4 | 1200×1600 | [prompt](IMAGES.md#webauthpaneldark) |
| adminLoginBg | images/auth/admin_login_bg.png | 16:9 | 1920×1080 | [prompt](IMAGES.md#adminloginbg) |
| adminLoginBgDark | images/auth/admin_login_bg_dark.png | 16:9 | 1920×1080 | [prompt](IMAGES.md#adminloginbgdark) |
| webLandingHero | images/marketing/landing_hero.png | 16:9 | 1920×1080 | [prompt](IMAGES.md#weblandinghero) |
| webLandingHeroDark | images/marketing/landing_hero_dark.png | 16:9 | 1920×1080 | [prompt](IMAGES.md#weblandingherodark) |
| emptyCampaigns | images/empty/empty_campaigns.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptycampaigns) |
| emptyApplications | images/empty/empty_applications.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptyapplications) |
| emptyApplicants | images/empty/empty_applicants.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptyapplicants) |
| emptyNotifications | images/empty/empty_notifications.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptynotifications) |
| emptyPayouts | images/empty/empty_payouts.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptypayouts) |
| emptyInvoices | images/empty/empty_invoices.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptyinvoices) |
| emptyPortfolio | images/empty/empty_portfolio.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptyportfolio) |
| emptySearch | images/empty/empty_search.png | 1:1 | 800×800 | [prompt](IMAGES.md#emptysearch) |
| errorGeneric | images/empty/error_generic.png | 1:1 | 800×800 | [prompt](IMAGES.md#errorgeneric) |
| offline | images/empty/offline.png | 1:1 | 800×800 | [prompt](IMAGES.md#offline) |
| kycShield | images/illustrations/kyc_shield.png | 1:1 | 800×800 | [prompt](IMAGES.md#kycshield) |
| payoutSuccess | images/illustrations/payout_success.png | 1:1 | 800×800 | [prompt](IMAGES.md#payoutsuccess) |
| applySuccess | images/illustrations/apply_success.png | 1:1 | 800×800 | [prompt](IMAGES.md#applysuccess) |
| creditsCoins | images/illustrations/credits_coins.png | 1:1 | 800×800 | [prompt](IMAGES.md#creditscoins) |
| socialConnect | images/illustrations/social_connect.png | 1:1 | 800×800 | [prompt](IMAGES.md#socialconnect) |
| hashtagIntel | images/illustrations/hashtag_intel.png | 1:1 | 800×800 | [prompt](IMAGES.md#hashtagintel) |
| avatarCreatorDefault | images/defaults/avatar_creator.png | 1:1 | 512×512 | [prompt](IMAGES.md#avatarcreatordefault) |
| avatarBrandDefault | images/defaults/logo_brand.png | 1:1 | 512×512 | [prompt](IMAGES.md#avatarbranddefault) |
| coverCreatorDefault | images/defaults/cover_creator.png | 3:1 | 1500×500 | [prompt](IMAGES.md#covercreatordefault) |
| coverCategoryFashion | images/covers/fashion.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryfashion) |
| coverCategoryBeauty | images/covers/beauty.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategorybeauty) |
| coverCategoryTech | images/covers/tech.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategorytech) |
| coverCategoryFood | images/covers/food.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryfood) |
| coverCategoryFitness | images/covers/fitness.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryfitness) |
| coverCategoryTravel | images/covers/travel.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategorytravel) |
| coverCategoryGaming | images/covers/gaming.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategorygaming) |
| coverCategoryFinance | images/covers/finance.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryfinance) |
| coverCategoryParenting | images/covers/parenting.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryparenting) |
| coverCategoryAutomotive | images/covers/automotive.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryautomotive) |
| coverCategoryLifestyle | images/covers/lifestyle.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategorylifestyle) |
| coverCategoryEducation | images/covers/education.png | 16:9 | 1600×900 | [prompt](IMAGES.md#covercategoryeducation) |
| templateMinimal | images/templates/minimal.png | 3:4 | 900×1200 | [prompt](IMAGES.md#templateminimal) |
| templateBold | images/templates/bold.png | 3:4 | 900×1200 | [prompt](IMAGES.md#templatebold) |
| templateEditorial | images/templates/editorial.png | 3:4 | 900×1200 | [prompt](IMAGES.md#templateeditorial) |
| templateGrid | images/templates/grid.png | 3:4 | 900×1200 | [prompt](IMAGES.md#templategrid) |
| templateSplit | images/templates/split.png | 3:4 | 900×1200 | [prompt](IMAGES.md#templatesplit) |
| posterLandingHowItWorks | images/marketing/poster_how_it_works.png | 16:9 | 1920×1080 | [prompt](IMAGES.md#posterlandinghowitworks) |
| posterCreatorIntro | images/onboarding/poster_creator_intro.png | 9:16 | 1080×1920 | [prompt](IMAGES.md#postercreatorintro) |
| posterBrandIntro | images/onboarding/poster_brand_intro.png | 9:16 | 1080×1920 | [prompt](IMAGES.md#posterbrandintro) |

Also generated with the images: web icons (`favicon.ico`, `favicon.png`, `icon-192.png`, `icon-512.png`, `apple-touch-icon.png`), Flutter launcher sources (`app_icon_1024.png`, `app_icon_foreground_1024.png`, `app_icon_background_1024.png`), Android `mipmap-*`, iOS and macOS `AppIcon.appiconset`, `web/icons/*`. See [IMAGES.md](IMAGES.md).
