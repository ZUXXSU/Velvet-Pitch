> Historical note (written before the Velvet Pitch rename/test phase). All queued work is done; see [STATUS.md](STATUS.md).

# Build queue (orchestrator) — MAX 8 agents concurrently, implement-only

## Running
- backend-core · backend-marketplace · infra · web-brand · flutter · backend-money · backend-intel · backend-admin-privacy

## Paused (resume via SendMessage "continue", in this order)
1. plugin-payments
2. plugin-social
3. plugin-cloud
4. plugin-messaging/push/kyc/shared
- research 11–15 DONE

## Next (launch as slots free, in order)
1. plugin-gateway + console + compose (include plugin/*/compose.fragment.yml, mount plugin/shared at /plugin/shared, plugin has its own package.json/workspace — do NOT add plugin to root pnpm-workspace) — Caddy/CoreDNS/local CA transparent mode, Velvet Pitch Local Console (4800), compose.plugin.yml (profiles), env/local.env + transparent.env, plugin README, root plugin:up scripts
5. web-admin — frontend/apps/admin static export at /admin (after web-brand packages)
6. integration-stitch backend — reconcile imports/DI/module wiring across core+marketplace+money+intel+admin (read-only cross-check + fixes, no runs)
7. integration-stitch frontend/flutter — align api-client + Flutter repos with final backend controllers
8. docs — ARCHITECTURE.md, API.md (from controllers), root README quickstart
9. seed + demo data pass — full demo dataset across all modules, privacy seed hook-up

10. comment-strip pass — remove every comment from all code/config files (CONTRACT §12), incl. images agent files + original Flutter comments
