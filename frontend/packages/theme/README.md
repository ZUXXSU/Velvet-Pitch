# @velvet/theme

Velvet design system tokens (light and dark) for Velvet Pitch. Import `@velvet/theme/velvet.css` (already pulled in by `@velvet/config/tailwind/preset.css`). Colour values live in `src/velvet.css` and `src/tokens.ts` and follow CONTRACT section 14.

## Brand font (single switch)

The logo wordmark and brand titles use the `font-brand` utility, which reads the CSS variable `--font-brand`.

Each app sets it in `src/app/layout.tsx`:

```ts
const brand = localFont({ src: '../../public/fonts/GreatVibes-Regular.ttf', variable: '--font-brand', display: 'swap' });
```

To switch to another script font (for example Pristacy), replace the TTF in `packages/theme/fonts` and in each app's `public/fonts`, then change the `src` path in both layouts and the fallback family name in the `font-brand` utility in `src/velvet.css`.
