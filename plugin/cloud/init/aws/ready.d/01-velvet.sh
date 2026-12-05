#!/bin/sh
set -eu

ENDPOINT="${VELVET_AWS_ENDPOINT:-http://localhost:4566}"
REGION="${AWS_DEFAULT_REGION:-ap-south-1}"
ORIGINS="${VELVET_WEB_ORIGINS:-http://localhost:8080,http://10.0.2.2:8080}"

awsl() {
  aws --endpoint-url "$ENDPOINT" --region "$REGION" --output text "$@"
}

origins_json=$(printf '%s' "$ORIGINS" | awk -F, '{ for (i = 1; i <= NF; i++) { printf "%s\"%s\"", (i > 1 ? "," : ""), $i } }')

cors_file=$(mktemp)
cat > "$cors_file" <<EOF
{
  "CORSRules": [
    {
      "AllowedOrigins": [$origins_json],
      "AllowedMethods": ["GET", "PUT", "HEAD", "POST"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag", "x-amz-request-id", "x-amz-version-id"],
      "MaxAgeSeconds": 3600
    }
  ]
}
EOF

for bucket in velvet-media velvet-kyc; do
  if ! awsl s3api head-bucket --bucket "$bucket" >/dev/null 2>&1; then
    awsl s3api create-bucket --bucket "$bucket" --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null
  fi
  awsl s3api put-bucket-cors --bucket "$bucket" --cors-configuration "file://$cors_file" >/dev/null
  awsl s3api put-public-access-block --bucket "$bucket" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true >/dev/null 2>&1 || true
  awsl s3api put-bucket-encryption --bucket "$bucket" --server-side-encryption-configuration '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}' >/dev/null 2>&1 || true
done
awsl s3api put-bucket-versioning --bucket velvet-kyc --versioning-configuration Status=Enabled >/dev/null 2>&1 || true
rm -f "$cors_file"

ensure_key() {
  alias_name="$1"
  description="$2"
  existing=$(awsl kms list-aliases --query "Aliases[?AliasName=='$alias_name'].TargetKeyId | [0]" 2>/dev/null || true)
  if [ -z "$existing" ] || [ "$existing" = "None" ]; then
    key_id=$(awsl kms create-key --description "$description" --key-usage ENCRYPT_DECRYPT --key-spec SYMMETRIC_DEFAULT --query KeyMetadata.KeyId)
    awsl kms create-alias --alias-name "$alias_name" --target-key-id "$key_id" >/dev/null
    awsl kms enable-key-rotation --key-id "$key_id" >/dev/null 2>&1 || true
  fi
}

ensure_key alias/velvet-pii "Velvet Pitch PII envelope key"
ensure_key alias/velvet-kyc "Velvet Pitch KYC envelope key"

for identity in no-reply@velvet.local velvet.local; do
  awsl sesv2 create-email-identity --email-identity "$identity" >/dev/null 2>&1 || awsl ses verify-email-identity --email-address "$identity" >/dev/null 2>&1 || true
done

ensure_secret() {
  name="$1"
  value="$2"
  if ! awsl secretsmanager describe-secret --secret-id "$name" >/dev/null 2>&1; then
    awsl secretsmanager create-secret --name "$name" --secret-string "$value" >/dev/null
  fi
}

ensure_secret velvet/local/DATABASE_URL "postgresql://velvet:velvet@postgres:5432/velvet"
ensure_secret velvet/local/REDIS_URL "redis://valkey:6379"
ensure_secret velvet/local/JWT_PRIVATE_KEY "replace-with-local-jwt-private-key"
ensure_secret velvet/local/RAZORPAY_KEY_SECRET "rzp_test_secret_local"
ensure_secret velvet/local/RAZORPAY_WEBHOOK_SECRET "rzp_webhook_secret_local"
ensure_secret velvet/local/META_APP_SECRET "meta_app_secret_local"
ensure_secret velvet/local/YOUTUBE_API_KEY "youtube_api_key_local"
ensure_secret velvet/local/OTP_API_KEY "otp_api_key_local"
ensure_secret velvet/local/KYC_API_KEY "kyc_api_key_local"
ensure_secret velvet/local/FCM_CREDENTIALS "{}"

echo "velvet aws seed complete"
