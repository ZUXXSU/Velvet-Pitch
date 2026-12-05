# Art agent C notes

Generator: `node tools/brand-art/build-C.mjs [stills|videos] [id-filter]`, verifier: `node tools/brand-art/verify-C.mjs`. Ids and timings: `branding/generated/C.json`.

Scenes (`tools/brand-art/scenes/`): `C-slide` (six onboarding slides, `--variant creator_1..brand_3`), `C-role` and `C-authhero` (illustrated 3:2 and 4:3, `--variant creator|brand`), `C-hero` (landing loop), `C-panel` (auth side panel loop), `C-admin` (admin login loop), `C-intro` (12 s story, `--variant creator|brand`). Shared UI cards, illustrations and the page helper `window.CX` live in `tools/brand-art/lib/ext-C.mjs`.

Stills for the loop slots are frame 0 of the matching video scene, so poster and video first frame are identical. Intro posters are frame 0 of `C-intro` (logo mark visible, title not yet written).

Mark colours come from the engine (flat `#FF40FF` disc, white V, yellow star `#FFFB00`); nothing in these scenes hardcodes a star colour.

Loops are 24 fps with every period dividing the duration. Intro videos are not loops: logo pop, title write-on, three message scenes (pop, circle mask reveal, wipe) and the closing logo with the tagline.
