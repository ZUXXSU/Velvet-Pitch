#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$PLUGIN_DIR/scripts/lib.sh"

FORCE=0
for a in "$@"; do
  case "$a" in
    --force) FORCE=1 ;;
    --no-trust) export VELVET_SKIP_TRUST=1 ;;
    --openssl) export VELVET_FORCE_OPENSSL=1 ;;
    *) die "unknown option $a (use --force, --no-trust, --openssl)" ;;
  esac
done

mkdir -p "$CA_DIR"
if [ "$FORCE" = "1" ]; then
  say "removing existing CA in $CA_DIR"
  rm -f "$CA_DIR/ca.pem" "$CA_DIR/ca-key.pem" "$CA_DIR/rootCA.pem" "$CA_DIR/rootCA-key.pem" "$CA_DIR/bundle.pem" "$CA_DIR/gateway-root.pem"
fi

if [ -f "$CA_DIR/ca.pem" ] && [ -f "$CA_DIR/ca-key.pem" ] && [ -f "$PLUGIN_DIR/cloud/certs/floci-az.pem" ]; then
  say "CA already present at $CA_DIR/ca.pem"
else
  [ -x "$PLUGIN_DIR/cloud/scripts/gen-certs.sh" ] || [ -f "$PLUGIN_DIR/cloud/scripts/gen-certs.sh" ] || die "plugin/cloud/scripts/gen-certs.sh not found"
  sh "$PLUGIN_DIR/cloud/scripts/gen-certs.sh"
fi

write_bundle

if command -v openssl >/dev/null 2>&1; then
  HASH=$(openssl x509 -inform PEM -subject_hash_old -in "$CA_DIR/ca.pem" -noout 2>/dev/null || true)
  if [ -n "$HASH" ]; then
    cp "$CA_DIR/ca.pem" "$CA_DIR/$HASH.0"
    chmod 644 "$CA_DIR/$HASH.0"
  fi
  say "fingerprint $(openssl x509 -in "$CA_DIR/ca.pem" -noout -fingerprint -sha256 | cut -d= -f2)"
fi
say "CA:      $CA_DIR/ca.pem"
say "bundle:  $CA_DIR/bundle.pem"
say "Node:    export NODE_EXTRA_CA_CERTS=$CA_DIR/ca.pem"
