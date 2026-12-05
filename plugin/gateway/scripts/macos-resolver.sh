#!/bin/sh
set -eu
ACTION="${1:-status}"
MODE="${2:-resolver}"
DNS_PORT="${VELVET_DNS_PORT:-53}"
GATEWAY_IP="${VELVET_GATEWAY_IP:-127.0.0.1}"
MARK_BEGIN="# >>> velvet-plugin"
MARK_END="# <<< velvet-plugin"

DOMAINS="razorpay.com cashfree.com instagram.com facebook.com google.com googleapis.com youtube.com msg91.com gupshup.io smsgupshup.com resend.com signzy.app signzy.tech idfy.com amazonaws.com windows.net azure.net microsoftonline.com"

HOSTS="api.razorpay.com checkout.razorpay.com sandbox.cashfree.com api.cashfree.com payout-gamma.cashfree.com payout-api.cashfree.com cac-gamma.cashfree.com cac-api.cashfree.com sdk.cashfree.com www.instagram.com api.instagram.com graph.instagram.com graph.facebook.com accounts.google.com oauth2.googleapis.com www.googleapis.com youtubeanalytics.googleapis.com www.youtube.com control.msg91.com api.msg91.com api.gupshup.io enterprise.smsgupshup.com api.resend.com fcm.googleapis.com api.signzy.app api-preproduction.signzy.app eve.idfy.com api.idfy.com s3.ap-south-1.amazonaws.com velvet-media.s3.ap-south-1.amazonaws.com velvet-kyc.s3.ap-south-1.amazonaws.com kms.ap-south-1.amazonaws.com email.ap-south-1.amazonaws.com secretsmanager.ap-south-1.amazonaws.com sts.ap-south-1.amazonaws.com devstoreaccount1.blob.core.windows.net devstoreaccount1-keyvault.vault.azure.net velvet-local.communication.azure.com login.microsoftonline.com storage.googleapis.com cloudkms.googleapis.com secretmanager.googleapis.com"

[ "$(uname -s)" = "Darwin" ] || { echo "macOS only" >&2; exit 1; }

flush() {
  sudo dscacheutil -flushcache || true
  sudo killall -HUP mDNSResponder 2>/dev/null || true
}

remove_hosts() {
  if grep -q "$MARK_BEGIN" /etc/hosts; then
    sudo sed -i '' "/$MARK_BEGIN/,/$MARK_END/d" /etc/hosts
    echo "removed velvet-plugin block from /etc/hosts"
  fi
}

remove_resolver() {
  for d in $DOMAINS; do
    f="/etc/resolver/$d"
    if [ -f "$f" ] && grep -q "nameserver 127.0.0.1" "$f"; then
      sudo rm -f "$f"
      echo "removed $f"
    fi
  done
}

case "$ACTION" in
  install)
    case "$MODE" in
      resolver)
        sudo mkdir -p /etc/resolver
        for d in $DOMAINS; do
          printf 'domain %s\nnameserver 127.0.0.1\nport %s\nsearch_order 1\n' "$d" "$DNS_PORT" | sudo tee "/etc/resolver/$d" >/dev/null
          echo "/etc/resolver/$d -> 127.0.0.1:$DNS_PORT"
        done
        ;;
      hosts)
        remove_hosts
        {
          echo "$MARK_BEGIN"
          for h in $HOSTS; do echo "$GATEWAY_IP $h"; done
          echo "$MARK_END"
        } | sudo tee -a /etc/hosts >/dev/null
        echo "added $(echo $HOSTS | wc -w | tr -d ' ') hostnames to /etc/hosts"
        ;;
      *) echo "mode must be resolver or hosts" >&2; exit 1 ;;
    esac
    flush
    echo "warning: these hostnames now resolve to the local gateway for the whole Mac until you run: $0 remove"
    ;;
  remove)
    remove_resolver
    remove_hosts
    flush
    ;;
  status)
    found=0
    for d in $DOMAINS; do
      if [ -f "/etc/resolver/$d" ] && grep -q "nameserver 127.0.0.1" "/etc/resolver/$d"; then echo "resolver  $d"; found=1; fi
    done
    if grep -q "$MARK_BEGIN" /etc/hosts 2>/dev/null; then echo "hosts     $(sed -n "/$MARK_BEGIN/,/$MARK_END/p" /etc/hosts | grep -vc velvet-plugin) entries"; found=1; fi
    [ "$found" = "1" ] || echo "not configured"
    ;;
  *)
    echo "usage: macos-resolver.sh install [resolver|hosts] | remove | status" >&2
    exit 1
    ;;
esac
