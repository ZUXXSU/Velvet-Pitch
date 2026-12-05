#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
CA="${VELVET_CA:-$PLUGIN_DIR/shared/ca/ca.pem}"
command -v xcrun >/dev/null 2>&1 || { echo "xcrun (Xcode) is required" >&2; exit 1; }
[ -f "$CA" ] || { echo "missing $CA (run sh plugin/scripts/gen-ca.sh)" >&2; exit 1; }

TARGETS="${1:-booted}"
if [ "$TARGETS" = "--all" ]; then
  TARGETS=$(xcrun simctl list devices booted | sed -nE 's/.*\(([0-9A-F-]{36})\) \(Booted\).*/\1/p')
  [ -n "$TARGETS" ] || { echo "no booted simulators" >&2; exit 1; }
fi

for t in $TARGETS; do
  xcrun simctl keychain "$t" add-root-cert "$CA"
  echo "trusted $CA on simulator $t"
done
if [ -f "$PLUGIN_DIR/shared/ca/gateway-root.pem" ] && ! cmp -s "$CA" "$PLUGIN_DIR/shared/ca/gateway-root.pem"; then
  for t in $TARGETS; do
    xcrun simctl keychain "$t" add-root-cert "$PLUGIN_DIR/shared/ca/gateway-root.pem"
    echo "trusted gateway root on simulator $t"
  done
fi
echo "the simulator shares the host resolver: run macos-resolver.sh install for transparent mode"
