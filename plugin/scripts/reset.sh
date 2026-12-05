#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$PLUGIN_DIR/scripts/lib.sh"

HARD=0
KEEP=0
for a in "$@"; do
  case "$a" in
    --hard) HARD=1 ;;
    --keep-events) KEEP=1 ;;
    *) die "unknown option $a (use --hard to recreate containers and volumes, --keep-events to keep the console timeline)" ;;
  esac
done

need curl

if [ "$HARD" = "1" ]; then
  need docker
  PROFILES_NOW="$VELVET_PROFILES"
  say "recreating containers and volumes"
  compose --profile "*" down --volumes --remove-orphans
  VELVET_PROFILES="${PROFILES_NOW:-cloud-emu mocks}"
  compose $(profile_args) up -d
  say "hard reset done"
  exit 0
fi

BODY='{}'
[ "$KEEP" = "1" ] && BODY='{"keepEvents":true}'

if curl -fsS -o /dev/null --max-time 2 http://localhost:4800/healthz 2>/dev/null; then
  say "resetting through the console"
  curl -fsS -X POST -H 'content-type: application/json' -d "$BODY" http://localhost:4800/api/reset
  echo
  exit 0
fi

warn "console is not running; calling each emulator directly"
post() {
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 -X "$1" "$2" 2>/dev/null || true)
  printf '  %-6s %-48s %s\n' "$1" "$2" "${code:-000}"
}
post POST http://localhost:4011/_admin/reset
post POST http://localhost:4600/__admin/reset
post POST http://localhost:4700/__admin/reset
post POST http://localhost:4710/__admin/reset
post POST http://localhost:4720/__admin/reset
post DELETE http://localhost:8025/api/v1/messages
post POST http://localhost:4566/_floci/state/reset
post POST http://localhost:4588/_floci/state/reset
say "floci state was wiped; restart floci-aws and cloud-seed to reseed buckets and keys, or use --hard"
