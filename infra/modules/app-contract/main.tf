locals {
  common_env = {
    NODE_ENV                    = var.app_env == "local" ? "development" : "production"
    APP_ENV                     = var.app_env
    SCHEDULER_MODE              = "external"
    CLOUD_PROVIDER              = var.cloud_provider
    LOG_LEVEL                   = var.log_level
    PUBLIC_API_URL              = var.public_api_url
    PUBLIC_WEB_URL              = var.public_web_url
    PUBLIC_ADMIN_URL            = var.public_admin_url
    CDN_URL                     = var.cdn_url
    OTEL_EXPORTER_OTLP_ENDPOINT = var.otel_exporter_otlp_endpoint
  }

  backend_env = merge(
    local.common_env,
    {
      REDIS_TLS              = tostring(var.redis_tls)
      REDIS_CLUSTER          = tostring(var.redis_cluster)
      QUEUE_PREFIX           = "{velvet}"
      STORAGE_BUCKET_PUBLIC  = var.storage_bucket_public
      STORAGE_BUCKET_PRIVATE = var.storage_bucket_private
      STORAGE_SIGNED_URL_TTL = tostring(var.storage_signed_url_ttl)
      KMS_KEY_ID             = var.kms_key_id
      EMAIL_PROVIDER         = var.email_provider
      EMAIL_FROM             = var.email_from
      RAZORPAY_KEY_ID        = var.razorpay_key_id
      RAZORPAYX_ACCOUNT_NO   = var.razorpayx_account_no
      META_APP_ID            = var.meta_app_id
      OTP_PROVIDER           = var.otp_provider
      KYC_PROVIDER           = var.kyc_provider
      CASHFREE_ENV           = var.cashfree_env
      FCM_PROJECT_ID         = var.fcm_project_id
      ADMIN_HOSTS            = join(",", var.admin_hosts)
      ADMIN_ALLOWED_CIDRS    = join(",", var.admin_allowed_cidrs)
    },
    var.cloud_env,
    var.extra_env,
  )

  backend_secret_keys = [
    "DATABASE_URL",
    "DIRECT_DATABASE_URL",
    "REDIS_URL",
    "JWT_PRIVATE_KEY",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "RAZORPAYX_KEY_ID",
    "RAZORPAYX_KEY_SECRET",
    "RAZORPAYX_WEBHOOK_SECRET",
    "CASHFREE_APP_ID",
    "CASHFREE_SECRET_KEY",
    "CASHFREE_WEBHOOK_SECRET",
    "CASHFREE_PAYOUT_CLIENT_ID",
    "CASHFREE_PAYOUT_CLIENT_SECRET",
    "CASHFREE_PAYOUT_PUBLIC_KEY",
    "META_APP_SECRET",
    "YOUTUBE_API_KEY",
    "OTP_API_KEY",
    "KYC_API_KEY",
    "FCM_CREDENTIALS",
    "EMAIL_API_KEY",
  ]

  operator_secret_keys = [
    "JWT_PRIVATE_KEY",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "RAZORPAYX_KEY_ID",
    "RAZORPAYX_KEY_SECRET",
    "RAZORPAYX_WEBHOOK_SECRET",
    "CASHFREE_APP_ID",
    "CASHFREE_SECRET_KEY",
    "CASHFREE_WEBHOOK_SECRET",
    "CASHFREE_PAYOUT_CLIENT_ID",
    "CASHFREE_PAYOUT_CLIENT_SECRET",
    "CASHFREE_PAYOUT_PUBLIC_KEY",
    "META_APP_SECRET",
    "YOUTUBE_API_KEY",
    "OTP_API_KEY",
    "KYC_API_KEY",
    "FCM_CREDENTIALS",
    "EMAIL_API_KEY",
  ]

  required_cloud_keys = {
    aws   = ["AWS_REGION"]
    azure = ["AZURE_CLIENT_ID", "AZURE_STORAGE_ACCOUNT", "AZURE_COMMUNICATION_ENDPOINT"]
    gcp   = ["GCP_PROJECT_ID", "GCP_SIGNER_SA_EMAIL"]
    local = ["S3_ENDPOINT", "SMTP_HOST"]
  }

  missing_cloud_keys = [
    for k in local.required_cloud_keys[var.cloud_provider] : k
    if trimspace(lookup(var.cloud_env, k, "")) == ""
  ]

  missing_secret_refs = [
    for k in local.backend_secret_keys : k
    if trimspace(lookup(var.secret_refs, k, "")) == ""
  ]

  service_env = {
    api     = merge(local.backend_env, { OTEL_SERVICE_NAME = "velvet-api", PORT = "8080" })
    worker  = merge(local.backend_env, { OTEL_SERVICE_NAME = "velvet-worker" })
    migrate = merge(local.backend_env, { OTEL_SERVICE_NAME = "velvet-migrate" })
  }

  service_secret_refs = {
    api     = { for k in local.backend_secret_keys : k => var.secret_refs[k] if contains(keys(var.secret_refs), k) }
    worker  = { for k in local.backend_secret_keys : k => var.secret_refs[k] if contains(keys(var.secret_refs), k) }
    migrate = { for k in ["DATABASE_URL", "DIRECT_DATABASE_URL"] : k => var.secret_refs[k] if contains(keys(var.secret_refs), k) }
  }

  scheduled_jobs = {
    metrics-poll = {
      description     = "Poll tracked posts for metrics (adaptive cadence)"
      cron_ist        = "0 */2 * * *"
      cron_utc        = "30 */2 * * *"
      aws_expression  = "cron(0 */2 * * ? *)"
      timeout_seconds = 5400
    }
    token-refresh = {
      description     = "Refresh Instagram/YouTube OAuth tokens nearing expiry"
      cron_ist        = "0 3 * * *"
      cron_utc        = "30 21 * * *"
      aws_expression  = "cron(0 3 * * ? *)"
      timeout_seconds = 3600
    }
    trust-nightly = {
      description     = "Recompute creator trust scores"
      cron_ist        = "0 2 * * *"
      cron_utc        = "30 20 * * *"
      aws_expression  = "cron(0 2 * * ? *)"
      timeout_seconds = 7200
    }
    hashtag-refresh = {
      description     = "Refresh hashtag lift materialized views"
      cron_ist        = "0 4 * * *"
      cron_utc        = "30 22 * * *"
      aws_expression  = "cron(0 4 * * ? *)"
      timeout_seconds = 3600
    }
    credit-reset = {
      description     = "Monthly free-credit reset (idempotent per IST month)"
      cron_ist        = "5 0 1 * *"
      cron_utc        = "5 0 1 * *"
      aws_expression  = "cron(5 0 1 * ? *)"
      timeout_seconds = 3600
    }
    payout-cycle = {
      description     = "Create and dispatch due payout batches"
      cron_ist        = "0 10 * * *"
      cron_utc        = "30 4 * * *"
      aws_expression  = "cron(0 10 * * ? *)"
      timeout_seconds = 3600
    }
    retention-sweep = {
      description     = "DPDP retention sweep (48 h notices, erasure/anonymisation)"
      cron_ist        = "0 1 * * *"
      cron_utc        = "30 19 * * *"
      aws_expression  = "cron(0 1 * * ? *)"
      timeout_seconds = 3600
    }
  }
}
