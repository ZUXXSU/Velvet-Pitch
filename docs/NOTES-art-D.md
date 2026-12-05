# Art D notes

- Scenes: tools/brand-art/scenes/D-*.mjs; runner tools/brand-art/build-D.mjs (id filter args); verify tools/brand-art/verify-D.mjs; helpers tools/brand-art/lib/ext-D.mjs.
- Delivered (all three app locations, identical bytes): brand/splash_bg(.dark) 1290x2796, brand/og_image 1200x630, marketing/poster_how_it_works 1920x1080, videos brand/splash_logo_reveal(+_dark) 3 s 24 fps, marketing/how_it_works 34 s 24 fps (4 scenes + end card), illustrations/payout_celebration 800x800 3 s (webm alpha, mp4 on #FFD9EA).
- Colours come from branding/logo_colors.json via tokens (flat disc, white V, gold star).
- Skipped by scope cut: branding/videos extras (scenes D-sting_vertical, D-lower_third, D-end_vertical, D-loading and jobs exist in build-D.mjs but were not rendered; verify-D reports them missing).
- Manifest: branding/generated/D.json. how_it_works renders in about 11 min with 2 workers.
