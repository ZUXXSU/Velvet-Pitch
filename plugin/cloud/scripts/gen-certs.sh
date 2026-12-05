#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
CLOUD_DIR=$(dirname "$SCRIPT_DIR")
PLUGIN_DIR=$(dirname "$CLOUD_DIR")
CA_DIR="${VELVET_CA_DIR:-$PLUGIN_DIR/shared/ca}"
OUT_DIR="${VELVET_CERT_OUT:-$CLOUD_DIR/certs}"
NAME="${1:-floci-az}"
if [ "$#" -gt 0 ]; then shift; fi
if [ "$#" -gt 0 ]; then
  HOSTS="$*"
else
  HOSTS="floci-az az.localhost.floci.io localhost.floci.io localhost 127.0.0.1 10.0.2.2 ::1"
fi

mkdir -p "$CA_DIR" "$OUT_DIR"

CA_CERT="$CA_DIR/ca.pem"
CA_KEY="$CA_DIR/ca-key.pem"
LEAF_CERT="$OUT_DIR/$NAME.pem"
LEAF_KEY="$OUT_DIR/$NAME-key.pem"

use_mkcert() {
  command -v mkcert >/dev/null 2>&1 && [ "${VELVET_FORCE_OPENSSL:-0}" != "1" ]
}

if use_mkcert; then
  export CAROOT="$CA_DIR"
  if [ ! -f "$CA_DIR/rootCA.pem" ] && [ -f "$CA_CERT" ] && [ -f "$CA_KEY" ]; then
    cp "$CA_CERT" "$CA_DIR/rootCA.pem"
    cp "$CA_KEY" "$CA_DIR/rootCA-key.pem"
  fi
  if [ "${VELVET_SKIP_TRUST:-0}" != "1" ]; then
    mkcert -install
  fi
  mkcert -cert-file "$LEAF_CERT" -key-file "$LEAF_KEY" $HOSTS
  cp "$CA_DIR/rootCA.pem" "$CA_CERT"
  cp "$CA_DIR/rootCA-key.pem" "$CA_KEY"
else
  command -v openssl >/dev/null 2>&1 || { echo "mkcert or openssl is required" >&2; exit 1; }
  if [ ! -f "$CA_CERT" ] || [ ! -f "$CA_KEY" ]; then
    openssl req -x509 -newkey rsa:3072 -sha256 -days 3650 -nodes \
      -keyout "$CA_KEY" -out "$CA_CERT" \
      -subj "/O=Velvet Pitch Local Plugin/CN=Velvet Pitch Local Plugin CA" \
      -addext "basicConstraints=critical,CA:TRUE,pathlen:0" \
      -addext "keyUsage=critical,keyCertSign,cRLSign" \
      -addext "subjectKeyIdentifier=hash"
  fi
  san=""
  for h in $HOSTS; do
    case "$h" in
      *[!0-9.]*)
        case "$h" in
          *:*) entry="IP:$h" ;;
          *) entry="DNS:$h" ;;
        esac
        ;;
      *) entry="IP:$h" ;;
    esac
    if [ -z "$san" ]; then san="$entry"; else san="$san,$entry"; fi
  done
  first=$(printf '%s' "$HOSTS" | awk '{print $1}')
  ext=$(mktemp)
  csr=$(mktemp)
  printf 'basicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature,keyEncipherment\nextendedKeyUsage=serverAuth,clientAuth\nsubjectAltName=%s\n' "$san" > "$ext"
  openssl req -new -newkey rsa:2048 -nodes -keyout "$LEAF_KEY" -out "$csr" -subj "/O=Velvet Pitch Local Plugin/CN=$first"
  openssl x509 -req -in "$csr" -CA "$CA_CERT" -CAkey "$CA_KEY" -CAcreateserial \
    -out "$LEAF_CERT" -days 825 -sha256 -extfile "$ext"
  rm -f "$ext" "$csr" "$CA_DIR/ca.srl"
fi

cat "$LEAF_CERT" "$CA_CERT" > "$OUT_DIR/$NAME-fullchain.pem"
chmod 644 "$CA_CERT" "$LEAF_CERT" "$LEAF_KEY" "$OUT_DIR/$NAME-fullchain.pem"
chmod 600 "$CA_KEY"

echo "CA:   $CA_CERT"
echo "Cert: $LEAF_CERT"
echo "Key:  $LEAF_KEY"
echo "SANs: $HOSTS"
