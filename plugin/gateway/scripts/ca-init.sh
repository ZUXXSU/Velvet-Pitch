#!/bin/sh
set -eu
CA_DIR=/plugin/shared/ca
mkdir -p "$CA_DIR"
if [ ! -f "$CA_DIR/ca.pem" ] || [ ! -f "$CA_DIR/ca-key.pem" ] || [ ! -f /plugin/cloud/certs/floci-az.pem ]; then
  command -v openssl >/dev/null 2>&1 || apk add --no-cache openssl >/dev/null
  VELVET_FORCE_OPENSSL=1 VELVET_SKIP_TRUST=1 sh /plugin/cloud/scripts/gen-certs.sh
fi
cp "$CA_DIR/ca.pem" "$CA_DIR/bundle.pem"
if [ -f "$CA_DIR/gateway-root.pem" ] && ! cmp -s "$CA_DIR/ca.pem" "$CA_DIR/gateway-root.pem"; then
  cat "$CA_DIR/gateway-root.pem" >> "$CA_DIR/bundle.pem"
fi
chmod 644 "$CA_DIR/ca.pem" "$CA_DIR/bundle.pem"
echo "ca-init: $CA_DIR/ca.pem ready"
