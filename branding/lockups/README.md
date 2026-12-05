# Velvet Pitch title lockups

All lockups are generated from glyph outlines (no font needed). Regenerate: `node tools/brand-art/build-lockups.mjs`. Each exists as SVG plus a transparent 3000 px wide PNG in four variants: `colour` (on light), `white` (dark / pink backgrounds), `plum` (ink `#3A0F2E`), `mono` (black).

| Family | Files | Notes |
|---|---|---|
| a. Single line | `wordmark_single_line_{colour,white,plum,mono}` | "Velvet Pitch" on one line |
| b. Two line | `wordmark_two_line_*` | "Velvet" over "Pitch", second line offset right |
| c. Horizontal | `logo_horizontal_*` | mark left, single-line title right |
| d. Stacked | `logo_stacked_*` | mark above single-line title |
| e. Square concept | `logo_square_concept_*` | 1:1 rounded tile, mark over two-line title. Idea only, not wired anywhere |

Colour variant: mark `#FF40FF` with white V + star, title gradient `#FF40FF` to `#A818A8`. For dark backgrounds use `white`, or the dark gradient `#FF40FF` to `#FFA6FF` via `wordmark({theme:'dark'})`.

## Clear space and safe area
- Built-in padding is 8% of the longer side; keep at least that much empty around the file edges.
- Clear space around the lockup = height of the "V" capital of the title. No text, edges or ornaments inside it.
- Square concept: tile corner radius 22% of the side, contents sit inside a 12% inner margin.

## Minimum sizes
- Single line: 120 px wide on screen (30 mm in print). Two line: 90 px wide.
- Mark alone: 24 px. Horizontal / stacked: 160 px wide.
- Below these sizes use the mark only.

## Do
- Use `white` on pink or photo-free dark backgrounds, `plum` on pale backgrounds without gradient, `mono` for single-colour print.
- Keep contrast at 3:1 minimum between title and background (gradient end `#A818A8` passes on all brand light backgrounds).
- Scale proportionally.

## Do not
- Do not recolour outside the four variants, add shadows or outlines, rotate, stretch, or retype the title in another font.
- Do not place the colour variant on `#FF40FF`-like magentas or busy imagery.
- Do not crop swashes of the V and P.
