#!/bin/sh
set -u
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
. "$PLUGIN_DIR/scripts/lib.sh"

PASS=0
FAIL=0
WARNS=0
ok() { PASS=$((PASS + 1)); printf '  \033[32mok\033[0m    %s\n' "$*"; }
bad() { FAIL=$((FAIL + 1)); printf '  \033[31mfail\033[0m  %s\n' "$*"; }
meh() { WARNS=$((WARNS + 1)); printf '  \033[33mwarn\033[0m  %s\n' "$*"; }

probe() {
  label="$1"
  url="$2"
  extra="${3:-}"
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 $extra "$url" 2>/dev/null || true)
  case "$code" in
    2*|3*) ok "$(printf '%-28s %-52s %s' "$label" "$url" "$code")" ;;
    000|"") bad "$(printf '%-28s %-52s %s' "$label" "$url" "unreachable")" ;;
    *) meh "$(printf '%-28s %-52s %s' "$label" "$url" "$code")" ;;
  esac
}

say "tools"
if command -v docker >/dev/null 2>&1; then
  v=$(docker compose version --short 2>/dev/null || true)
  if [ -n "$v" ]; then
    major=$(printf '%s' "$v" | sed 's/^v//' | cut -d. -f1)
    minor=$(printf '%s' "$v" | sed 's/^v//' | cut -d. -f2)
    if [ "${major:-0}" -gt 2 ] || { [ "${major:-0}" -eq 2 ] && [ "${minor:-0}" -ge 24 ]; }; then ok "docker compose $v"; else bad "docker compose $v (need >= 2.24 for include overrides)"; fi
  else
    bad "docker compose v2 not available"
  fi
else
  bad "docker not installed"
fi
command -v curl >/dev/null 2>&1 && ok "curl" || bad "curl not installed"
command -v openssl >/dev/null 2>&1 && ok "openssl" || meh "openssl not installed (needed for CA hash and android-trust-ca.sh)"
command -v mkcert >/dev/null 2>&1 && ok "mkcert" || meh "mkcert not installed (CA falls back to openssl and is not auto-trusted)"
command -v adb >/dev/null 2>&1 && ok "adb" || meh "adb not installed (Android device setup unavailable)"

say "local CA"
if [ -f "$CA_DIR/ca.pem" ]; then
  ok "$CA_DIR/ca.pem"
  if command -v openssl >/dev/null 2>&1; then
    exp=$(openssl x509 -in "$CA_DIR/ca.pem" -noout -enddate 2>/dev/null | cut -d= -f2)
    ok "expires $exp"
  fi
else
  bad "missing $CA_DIR/ca.pem (run sh plugin/scripts/gen-ca.sh)"
fi
[ -f "$CA_DIR/ca-key.pem" ] && ok "CA key present" || bad "missing CA key $CA_DIR/ca-key.pem"
[ -f "$PLUGIN_DIR/cloud/certs/floci-az.pem" ] && ok "floci-az TLS certificate" || bad "missing plugin/cloud/certs/floci-az.pem"
[ -f "$CA_DIR/bundle.pem" ] && ok "bundle.pem" || meh "bundle.pem missing (created by up.sh / gen-ca.sh)"

say "active stack"
if [ -n "$VELVET_PROFILES" ]; then ok "profiles: $VELVET_PROFILES"; else meh "no plugin/env/.active state (stack not started with up.sh)"; fi
[ -z "$VELVET_EXTRA_ENV_FILES" ] || ok "compose overlays: $VELVET_EXTRA_ENV_FILES"

say "emulators"
probe "console" http://localhost:4800/healthz
probe "payments api" http://localhost:4010/v1/checkout.js
probe "payments admin" http://localhost:4011/_admin/health
probe "social admin" http://localhost:4600/healthz
probe "social google jwks" http://localhost:4607/oauth2/v3/certs
probe "google token router" http://localhost:4609/healthz
probe "messaging" http://localhost:4700/__admin/health
probe "push" http://localhost:4710/__admin/health
probe "kyc" http://localhost:4720/__admin/health
probe "mailpit" http://localhost:8025/readyz
probe "floci aws" http://localhost:4566/_floci/init
probe "floci azure" "https://localhost:4577/devstoreaccount1?comp=list" "--cacert $CA_DIR/ca.pem"
probe "floci gcp" http://localhost:4588/_floci/health
for pair in postgres:5432 valkey:6379 smtp:1025; do
  name=${pair%%:*}
  port=${pair##*:}
  if command -v nc >/dev/null 2>&1 && nc -z -w 2 127.0.0.1 "$port" >/dev/null 2>&1; then ok "$(printf '%-28s tcp 127.0.0.1:%s' "$name" "$port")"; else bad "$(printf '%-28s tcp 127.0.0.1:%s closed' "$name" "$port")"; fi
done
probe "glitchtip (obs)" http://localhost:8030/_health/

say "overlay base URLs from plugin/env/local.env"
grep -E '^[A-Z0-9_]+_(BASE|URL|ENDPOINT)=http' "$PLUGIN_DIR/env/local.env" | grep -vE '^(PUBLIC_|SENTRY_)' | while IFS='=' read -r key val; do
  host=$(printf '%s' "$val" | sed -E 's#^(https?://[^/]+).*#\1#')
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 3 "$host/" 2>/dev/null || true)
  case "$code" in
    000|"") printf '  \033[31mdown\033[0m  %-30s %s\n' "$key" "$val" ;;
    *) printf '  \033[32mup\033[0m    %-30s %s\n' "$key" "$val" ;;
  esac
done

case " $VELVET_PROFILES " in
  *" gateway "*|*" full "*)
    say "transparent gateway"
    if command -v dig >/dev/null 2>&1; then
      ans=$(dig +short +time=2 +tries=1 @127.0.0.1 -p "${VELVET_DNS_PORT:-53}" api.razorpay.com 2>/dev/null | head -1)
      [ -n "$ans" ] && ok "coredns api.razorpay.com -> $ans" || bad "coredns not answering on 127.0.0.1:${VELVET_DNS_PORT:-53}"
      ans=$(dig +short +time=2 +tries=1 @127.0.0.1 -p "${VELVET_DNS_PORT:-53}" velvet-media.s3.ap-south-1.amazonaws.com 2>/dev/null | head -1)
      [ -n "$ans" ] && ok "coredns wildcard s3 -> $ans" || bad "coredns wildcard template not answering"
    else
      meh "dig not installed; skipping DNS checks"
    fi
    for h in api.razorpay.com sandbox.cashfree.com control.msg91.com fcm.googleapis.com graph.facebook.com www.googleapis.com oauth2.googleapis.com api.signzy.app s3.ap-south-1.amazonaws.com storage.googleapis.com; do
      code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 4 --cacert "$CA_DIR/ca.pem" --resolve "$h:443:127.0.0.1" "https://$h/" 2>/dev/null || true)
      case "$code" in
        000|"") bad "$(printf '%-36s TLS or routing failed' "$h")" ;;
        *) ok "$(printf '%-36s HTTP %s via gateway' "$h" "$code")" ;;
      esac
    done
    if [ "$(uname -s)" = "Darwin" ]; then
      if grep -q "velvet-plugin" /etc/hosts 2>/dev/null || ls /etc/resolver/ 2>/dev/null | grep -q .; then ok "macOS resolver entries present"; else meh "macOS resolver not configured (sh plugin/gateway/scripts/macos-resolver.sh install)"; fi
    fi
    ;;
esac

if command -v adb >/dev/null 2>&1 && [ -n "$(adb devices 2>/dev/null | sed 1d | grep -w device || true)" ]; then
  say "android"
  rev=$(adb reverse --list 2>/dev/null | wc -l | tr -d ' ')
  [ "$rev" -gt 0 ] && ok "$rev adb reverse rules" || meh "no adb reverse rules (sh plugin/gateway/scripts/adb-reverse.sh)"
fi

echo
say "passed $PASS · warnings $WARNS · failed $FAIL"
[ "$FAIL" -eq 0 ]
