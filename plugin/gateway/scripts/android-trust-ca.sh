#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
CA="${VELVET_CA:-$PLUGIN_DIR/shared/ca/ca.pem}"
command -v adb >/dev/null 2>&1 || { echo "adb is required" >&2; exit 1; }
command -v openssl >/dev/null 2>&1 || { echo "openssl is required" >&2; exit 1; }
[ -f "$CA" ] || { echo "missing $CA (run sh plugin/scripts/gen-ca.sh)" >&2; exit 1; }

ADB="adb"
[ -z "${ANDROID_SERIAL:-}" ] || ADB="adb -s $ANDROID_SERIAL"

HASH=$(openssl x509 -inform PEM -subject_hash_old -in "$CA" -noout)
NAME="$HASH.0"
TMP_DIR=$(mktemp -d)
trap 'rm -rf "$TMP_DIR"' EXIT
openssl x509 -in "$CA" -out "$TMP_DIR/$NAME"
openssl x509 -in "$CA" -noout -text -fingerprint >> "$TMP_DIR/$NAME"

SDK=$($ADB shell getprop ro.build.version.sdk | tr -d '\r')
BUILD=$($ADB shell getprop ro.build.type | tr -d '\r')
echo "device sdk=$SDK build=$BUILD cert=$NAME"
case "$BUILD" in
  userdebug|eng) ;;
  *) echo "system CA injection needs a userdebug/eng image (a Google APIs AVD, not Google Play)" >&2; exit 1 ;;
esac

$ADB root >/dev/null
$ADB wait-for-device
$ADB push "$TMP_DIR/$NAME" "/data/local/tmp/$NAME" >/dev/null

if [ "${SDK:-0}" -lt 34 ]; then
  if ! $ADB remount >/dev/null 2>&1; then
    echo "remount failed: start the emulator with -writable-system and run 'adb disable-verity' once" >&2
    exit 1
  fi
  $ADB shell "cp /data/local/tmp/$NAME /system/etc/security/cacerts/$NAME && chmod 644 /system/etc/security/cacerts/$NAME && chown root:root /system/etc/security/cacerts/$NAME"
  echo "installed into /system/etc/security/cacerts (persistent); rebooting"
  $ADB reboot
  exit 0
fi

cat > "$TMP_DIR/inject.sh" <<INJECT
set -e
mkdir -p -m 700 /data/local/tmp/velvet-ca-copy
rm -rf /data/local/tmp/velvet-ca-copy/*
cp /apex/com.android.conscrypt/cacerts/* /data/local/tmp/velvet-ca-copy/
mount -t tmpfs tmpfs /system/etc/security/cacerts
mv /data/local/tmp/velvet-ca-copy/* /system/etc/security/cacerts/
cp /data/local/tmp/$NAME /system/etc/security/cacerts/$NAME
chown root:root /system/etc/security/cacerts/*
chmod 644 /system/etc/security/cacerts/*
chcon u:object_r:system_file:s0 /system/etc/security/cacerts/*
ZP=\$(pidof zygote || true)
ZP64=\$(pidof zygote64 || true)
for z in \$ZP \$ZP64; do
  nsenter --mount=/proc/\$z/ns/mnt -- /bin/mount --bind /system/etc/security/cacerts /apex/com.android.conscrypt/cacerts
done
for z in \$ZP \$ZP64; do
  for p in \$(ps -o PID -P \$z | grep -v PID); do
    nsenter --mount=/proc/\$p/ns/mnt -- /bin/mount --bind /system/etc/security/cacerts /apex/com.android.conscrypt/cacerts 2>/dev/null &
  done
done
wait
echo injected
INJECT
$ADB push "$TMP_DIR/inject.sh" /data/local/tmp/velvet-ca-inject.sh >/dev/null
$ADB shell sh /data/local/tmp/velvet-ca-inject.sh
echo "CA injected into the APEX conscrypt store for this boot; rerun after every emulator restart"
