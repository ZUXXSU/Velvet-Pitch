#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$PLUGIN_DIR/scripts/lib.sh"

VOLUMES=""
for a in "$@"; do
  case "$a" in
    -v|--volumes) VOLUMES="--volumes" ;;
    *) die "unknown option $a (use --volumes to also delete emulator data)" ;;
  esac
done

need docker
compose --profile "*" down --remove-orphans $VOLUMES
rm -f "$STATE_FILE"

if [ -f /etc/hosts ] && grep -q "velvet-plugin" /etc/hosts 2>/dev/null; then
  warn "/etc/hosts still routes real hostnames to the gateway: sh plugin/gateway/scripts/macos-resolver.sh remove"
fi
if [ -f /etc/resolver/razorpay.com ] && grep -q "nameserver 127.0.0.1" /etc/resolver/razorpay.com 2>/dev/null; then
  warn "/etc/resolver entries still point at the gateway: sh plugin/gateway/scripts/macos-resolver.sh remove"
fi
say "stopped"
