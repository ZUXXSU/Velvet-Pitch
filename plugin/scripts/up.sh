#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
VELVET_IGNORE_STATE=1
. "$PLUGIN_DIR/scripts/lib.sh"

usage() {
  cat <<USAGE
usage: plugin/scripts/up.sh [profile ...] [options]

profiles: core cloud-emu mocks gateway obs full app   (default: cloud-emu mocks)
options:
  --transparent       start the TLS gateway and give the backend container transparent.env
  --app               also run the backend in a container (profile app)
  --cloud aws|azure|gcp   cloud env file for the containerized backend (default aws)
  --build             rebuild images
  --no-ca             do not generate the local CA
USAGE
}

PROFILES=""
EXTRA=""
BUILD=""
GEN_CA=1
TRANSPARENT=0
APP=0
CLOUD="${VELVET_CLOUD:-aws}"

while [ "$#" -gt 0 ]; do
  case "$1" in
    -h|--help) usage; exit 0 ;;
    --transparent) TRANSPARENT=1 ;;
    --app) APP=1 ;;
    --build) BUILD="--build" ;;
    --no-ca) GEN_CA=0 ;;
    --cloud) shift; CLOUD="${1:-aws}" ;;
    --cloud=*) CLOUD="${1#--cloud=}" ;;
    core|cloud-emu|mocks|gateway|obs|full|app) PROFILES="$PROFILES $1" ;;
    *) usage; die "unknown argument $1" ;;
  esac
  shift
done

case "$CLOUD" in
  aws|azure|gcp) ;;
  *) die "--cloud must be aws, azure or gcp" ;;
esac

[ -n "$(printf '%s' "$PROFILES" | tr -d ' ')" ] || PROFILES="cloud-emu mocks"
if [ "$TRANSPARENT" = "1" ]; then
  case " $PROFILES " in *" gateway "*|*" full "*) ;; *) PROFILES="$PROFILES gateway" ;; esac
  EXTRA="$EXTRA compose.transparent.env"
fi
if [ "$APP" = "1" ]; then
  case " $PROFILES " in *" app "*) ;; *) PROFILES="$PROFILES app" ;; esac
fi
case " $PROFILES " in *" app "*) EXTRA="$EXTRA compose.app.env" ;; esac

need docker
docker compose version >/dev/null 2>&1 || die "docker compose v2 is required"

if [ "$TRANSPARENT" = "1" ] && [ "$CLOUD" != "aws" ]; then
  warn "transparent mode uses plugin/env/transparent.env (CLOUD_PROVIDER inside it); --cloud $CLOUD ignored"
elif [ "$TRANSPARENT" = "0" ]; then
  export VELVET_CLOUD_ENV_FILE="plugin/cloud/env/$CLOUD.env"
fi

if [ "$GEN_CA" = "1" ] && { [ ! -f "$CA_DIR/ca.pem" ] || [ ! -f "$CA_DIR/ca-key.pem" ] || [ ! -f "$PLUGIN_DIR/cloud/certs/floci-az.pem" ]; }; then
  say "generating local CA"
  sh "$PLUGIN_DIR/scripts/gen-ca.sh"
fi
write_bundle

[ -f "$PLUGIN_DIR/env/local.docker.env" ] || sh "$PLUGIN_DIR/scripts/gen-docker-env.sh"

VELVET_PROFILES=$(printf '%s' "$PROFILES" | tr -s ' ' | sed 's/^ //')
VELVET_EXTRA_ENV_FILES=$(printf '%s' "$EXTRA" | tr -s ' ' | sed 's/^ //')
{
  printf 'VELVET_PROFILES="%s"\n' "$VELVET_PROFILES"
  printf 'VELVET_EXTRA_ENV_FILES="%s"\n' "$VELVET_EXTRA_ENV_FILES"
  printf 'VELVET_CLOUD_ENV_FILE="%s"\n' "${VELVET_CLOUD_ENV_FILE:-plugin/env/transparent.env}"
  printf 'export VELVET_CLOUD_ENV_FILE\n'
} > "$STATE_FILE"

say "profiles: $VELVET_PROFILES"
[ -z "$VELVET_EXTRA_ENV_FILES" ] || say "compose env overlays: $VELVET_EXTRA_ENV_FILES"

compose $(profile_args) up -d $BUILD --remove-orphans

case " $VELVET_PROFILES " in
  *" gateway "*|*" full "*)
    say "exporting gateway root CA"
    sh "$PLUGIN_DIR/gateway/scripts/ca-export.sh" || warn "CA export failed; rerun plugin/gateway/scripts/ca-export.sh once caddy is healthy"
    ;;
esac

case " $VELVET_PROFILES " in
  *" mocks "*|*" full "*)
    if command -v curl >/dev/null 2>&1 && wait_http http://localhost:4800/healthz 90; then
      say "console ready"
    else
      warn "console did not answer on :4800 yet; check: docker compose logs console"
    fi
    ;;
esac

cat <<INFO

  Velvet Pitch Local Console   http://localhost:4800
  Mailpit               http://localhost:8025
  Payments              http://localhost:4010  (inspector http://localhost:4011)
  Social                http://localhost:4600
  Messaging inbox       http://localhost:4700
  Push inbox            http://localhost:4710
  KYC                   http://localhost:4720
  Floci AWS/Azure/GCP   :4566 / :4577 / :4588

  Backend on host:  set -a; . plugin/env/local.env; set +a; export NODE_EXTRA_CA_CERTS="$CA_DIR/ca.pem"
  Then:             pnpm --filter @velvet/backend dev
  Diagnostics:      sh plugin/scripts/doctor.sh

INFO
