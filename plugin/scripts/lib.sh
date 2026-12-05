ROOT_DIR=$(dirname "$PLUGIN_DIR")
STATE_FILE="$PLUGIN_DIR/env/.active"
CA_DIR="$PLUGIN_DIR/shared/ca"
VELVET_EXTRA_ENV_FILES="${VELVET_EXTRA_ENV_FILES:-}"
VELVET_PROFILES="${VELVET_PROFILES:-}"

if [ -f "$STATE_FILE" ] && [ "${VELVET_IGNORE_STATE:-0}" != "1" ]; then
  . "$STATE_FILE"
fi

say() {
  printf '\033[1;35m[velvet-plugin]\033[0m %s\n' "$*"
}

warn() {
  printf '\033[1;33m[velvet-plugin]\033[0m %s\n' "$*" >&2
}

die() {
  printf '\033[1;31m[velvet-plugin]\033[0m %s\n' "$*" >&2
  exit 1
}

need() {
  command -v "$1" >/dev/null 2>&1 || die "$1 is required${2:+ ($2)}"
}

compose() {
  n=$#
  for f in $VELVET_EXTRA_ENV_FILES; do
    set -- "$@" --env-file "$PLUGIN_DIR/env/$f"
  done
  i=0
  while [ "$i" -lt "$n" ]; do
    a=$1
    shift
    set -- "$@" "$a"
    i=$((i + 1))
  done
  docker compose --project-directory "$ROOT_DIR" -f "$ROOT_DIR/docker-compose.yml" -f "$PLUGIN_DIR/compose.plugin.yml" --env-file "$PLUGIN_DIR/env/compose.env" "$@"
}

profile_args() {
  out=""
  for p in $VELVET_PROFILES; do
    out="$out --profile $p"
  done
  printf '%s' "$out"
}

write_bundle() {
  [ -f "$CA_DIR/ca.pem" ] || return 0
  cp "$CA_DIR/ca.pem" "$CA_DIR/bundle.pem"
  if [ -f "$CA_DIR/gateway-root.pem" ] && ! cmp -s "$CA_DIR/ca.pem" "$CA_DIR/gateway-root.pem"; then
    cat "$CA_DIR/gateway-root.pem" >> "$CA_DIR/bundle.pem"
  fi
  chmod 644 "$CA_DIR/bundle.pem"
}

wait_http() {
  url="$1"
  tries="${2:-60}"
  i=0
  while [ "$i" -lt "$tries" ]; do
    if curl -fsS -o /dev/null --max-time 2 "$url" 2>/dev/null; then
      return 0
    fi
    i=$((i + 1))
    sleep 1
  done
  return 1
}
