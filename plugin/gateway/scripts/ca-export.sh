#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
. "$PLUGIN_DIR/scripts/lib.sh"

need docker
mkdir -p "$CA_DIR"
SRC=/data/caddy/pki/authorities/velvet/root.crt
TMP="$CA_DIR/.gateway-root.tmp"
i=0
until compose cp "caddy:$SRC" "$TMP" >/dev/null 2>&1; do
  i=$((i + 1))
  [ "$i" -lt 30 ] || die "caddy has not written $SRC yet (is the gateway profile running?)"
  sleep 1
done
mv "$TMP" "$CA_DIR/gateway-root.pem"
chmod 644 "$CA_DIR/gateway-root.pem"
write_bundle

if cmp -s "$CA_DIR/ca.pem" "$CA_DIR/gateway-root.pem"; then
  say "gateway signs with the shared plugin CA ($CA_DIR/ca.pem)"
else
  warn "gateway root differs from the shared CA; use $CA_DIR/bundle.pem (set VELVET_CA_FILE=/plugin/shared/ca/bundle.pem)"
fi
if command -v openssl >/dev/null 2>&1; then
  HASH=$(openssl x509 -inform PEM -subject_hash_old -in "$CA_DIR/gateway-root.pem" -noout)
  cp "$CA_DIR/gateway-root.pem" "$CA_DIR/$HASH.0"
  say "android system-store name: $HASH.0"
  say "sha256 $(openssl x509 -in "$CA_DIR/gateway-root.pem" -noout -fingerprint -sha256 | cut -d= -f2)"
fi
say "exported $CA_DIR/gateway-root.pem and $CA_DIR/bundle.pem"
