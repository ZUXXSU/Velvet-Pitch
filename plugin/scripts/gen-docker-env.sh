#!/bin/sh
set -eu
PLUGIN_DIR=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
SRC="${1:-$PLUGIN_DIR/env/local.env}"
OUT="${2:-$PLUGIN_DIR/env/local.docker.env}"
sed -E \
  -e '/^(RAZORPAY_CHECKOUT_URL|CASHFREE_SDK_URL|GOOGLE_OAUTH_BASE|INSTAGRAM_OAUTH_BASE|PUBLIC_[A-Z_]+|CORS_ORIGINS|S3_ENDPOINT|STORAGE_EMULATOR_HOST|AZURE_STORAGE_CONNECTION_STRING)=/b' \
  -e 's#localhost:5432#postgres:5432#g' \
  -e 's#localhost:6379#valkey:6379#g' \
  -e 's#localhost:4010#payments:4010#g' \
  -e 's#localhost:4011#payments:4011#g' \
  -e 's#localhost:4609#google-token-router:4609#g' \
  -e 's#localhost:(460[0-8])#social:\1#g' \
  -e 's#localhost:4700#messaging:4700#g' \
  -e 's#localhost:4710#push:4710#g' \
  -e 's#localhost:4720#kyc:4720#g' \
  -e 's#localhost:4800#console:4800#g' \
  -e 's#localhost:4566#floci-aws:4566#g' \
  -e 's#localhost:4577#floci-az:4577#g' \
  -e 's#localhost:4588#floci-gcp:4588#g' \
  -e 's#^SMTP_HOST=localhost$#SMTP_HOST=mailpit#' \
  -e 's#=\.\./plugin/#=/plugin/#' \
  "$SRC" > "$OUT"
echo "wrote $OUT"
