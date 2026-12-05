#!/bin/sh
set -eu
command -v adb >/dev/null 2>&1 || { echo "adb is required" >&2; exit 1; }

SERIAL="${ANDROID_SERIAL:-}"
ACTION=add
WITH_GATEWAY=0
for a in "$@"; do
  case "$a" in
    remove|--remove) ACTION=remove ;;
    --gateway) WITH_GATEWAY=1 ;;
    -s=*) SERIAL="${a#-s=}" ;;
    *) echo "usage: adb-reverse.sh [--gateway] [remove] [-s=<serial>]" >&2; exit 1 ;;
  esac
done

ADB="adb"
[ -z "$SERIAL" ] || ADB="adb -s $SERIAL"

if [ "$ACTION" = "remove" ]; then
  $ADB reverse --remove-all
  echo "removed every adb reverse rule"
  exit 0
fi

PORTS="8080 3000 4010 4011 4600 4601 4602 4603 4604 4605 4606 4607 4608 4609 4700 4710 4720 4800 1025 8025 8030 4566 4577 4588"
[ "$WITH_GATEWAY" = "1" ] && PORTS="$PORTS 443"

for p in $PORTS; do
  if $ADB reverse "tcp:$p" "tcp:$p" >/dev/null 2>&1; then
    printf '  tcp:%-5s -> host:%s\n' "$p" "$p"
  else
    printf '  tcp:%-5s failed\n' "$p" >&2
  fi
done
echo "device localhost now reaches the host stack; use API_BASE_URL=http://localhost:8080 in --dart-define"
if [ "$WITH_GATEWAY" = "1" ]; then
  echo "transparent mode: start the emulator with -dns-server 127.0.0.1 and trust the CA via android-trust-ca.sh"
fi
