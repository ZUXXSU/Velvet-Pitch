# PDF rendering notes

Run: `node --env-file=.env tools/pdf/render-all.mjs [name-regex]` (API, worker, Redis, Postgres, storage stand-in must be up). It inserts real `pdf` jobs, the worker renders them with `PdfRendererService`, the PDFs are fetched via `/v1/jobs/:id`, converted with `tools/pdf/pdf2png.py` (Quartz + Pillow) and written with contact sheets to `.local/shots/pdf/`. Long-table cases clone an invoice with 45/30 lines and delete the clones afterwards.

Requirements: `PLAYWRIGHT_CHROMIUM_PATH` must point at a Chrome/Chromium binary (set in `.env` for local dev).

Templates covered: invoice, creator-invoice, credit-note, rate-card, portfolio tpl_min / tpl_edito / tpl_bold / tpl_soft / tpl_dark (export-table is rendered by the exports module, not by this script).

Fixes
- Supplier block on tax invoices was empty because blank `VELVET_*` env values were stored as empty strings; `??` replaced with `||` fallbacks in `money.config.ts`, `supplierView` and the demo seed.
- Avatars/covers from hosts outside the renderer allow-list produced broken-image icons; `PdfRendererService.imageUrl` now drops them so templates show initials/placeholders.
- portfolio tpl_bold and tpl_min spilled a footer-only or single-tile page; tile media heights reduced and the sidebar no longer stretches.

Invoice numbering
- Prefix from `INVOICE_PREFIX` (default `VP`), e.g. `VP/2026-27/0001`; sequence keys `VP:<fy>` and `VPCN:<fy>`.
- `tools/db/rename-invoice-prefix.mjs` migrates existing `HC/` numbers and sequences idempotently (`OLD_INVOICE_PREFIX`, `INVOICE_PREFIX`, `DATABASE_URL` overridable).

Known viewer artifact
- In the macOS Quartz rasteriser the page gradient shows a hard cut at the content end and translucent pills show rectangular halos. This is deterministic across templates and was not reproduced in another renderer; verify in Chrome/Acrobat when possible.
