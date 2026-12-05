locals {
  name          = "${var.project}-${var.env}"
  bucket_prefix = "${var.project_id}-${var.project}-${var.env}"

  admin_host = "${var.admin_subdomain}.${var.domain}"

  domains = merge(
    {
      api = "${var.api_subdomain}.${var.domain}"
      web = "${var.web_subdomain}.${var.domain}"
      cdn = "${var.cdn_subdomain}.${var.domain}"
    },
    var.admin_host_enabled ? { admin = local.admin_host } : {},
  )

  urls = {
    api   = "https://${local.domains["api"]}"
    web   = "https://${local.domains["web"]}"
    cdn   = "https://${local.domains["cdn"]}"
    admin = var.admin_host_enabled ? "https://${local.admin_host}/admin" : "https://${local.domains["web"]}/admin"
  }

  admin_hosts = var.admin_host_enabled ? [local.admin_host] : []

  cors_origins = concat(
    ["https://${local.domains["web"]}", "https://${local.domains["api"]}"],
    [for h in local.admin_hosts : "https://${h}"],
  )

  images = {
    for n in ["api", "worker", "kyc-scanner"] :
    n => "${module.registry.image_registry}/${n}:${var.image_tag}"
  }

  presets = {
    small = {
      api_min             = 0
      api_max             = 4
      api_cpu             = "1"
      api_memory          = "1Gi"
      worker_count        = 1
      worker_cpu          = "1"
      worker_memory       = "2Gi"
      job_cpu             = "1"
      job_memory          = "2Gi"
      sql_tier            = "db-custom-1-3840"
      sql_availability    = "ZONAL"
      sql_disk_gb         = 20
      sql_backups         = 7
      sql_max_connections = 100
      valkey_node_type    = "SHARED_CORE_NANO"
      valkey_replicas     = 0
      valkey_multi_zone   = false
      valkey_persistence  = false
      pii_protection      = "SOFTWARE"
      scanner_min         = 0
      deletion_protection = false
      force_destroy       = true
      log_retention_days  = 30
    }
    ha = {
      api_min             = 1
      api_max             = 20
      api_cpu             = "2"
      api_memory          = "2Gi"
      worker_count        = 2
      worker_cpu          = "2"
      worker_memory       = "4Gi"
      job_cpu             = "2"
      job_memory          = "4Gi"
      sql_tier            = "db-custom-2-8192"
      sql_availability    = "REGIONAL"
      sql_disk_gb         = 50
      sql_backups         = 14
      sql_max_connections = 400
      valkey_node_type    = "STANDARD_SMALL"
      valkey_replicas     = 1
      valkey_multi_zone   = true
      valkey_persistence  = true
      pii_protection      = "HSM"
      scanner_min         = 1
      deletion_protection = true
      force_destroy       = false
      log_retention_days  = 365
    }
  }

  p = local.presets[var.size_preset]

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

  infra_secret_keys = ["DATABASE_URL", "DIRECT_DATABASE_URL", "REDIS_URL"]

  reserved_env = ["PORT", "K_SERVICE", "K_REVISION", "K_CONFIGURATION"]

  run_env = {
    for svc, env in module.contract.service_env :
    svc => { for k, v in env : k => v if !contains(local.reserved_env, k) }
  }

  sa = {
    api       = google_service_account.runtime["api"]
    worker    = google_service_account.runtime["worker"]
    jobs      = google_service_account.runtime["jobs"]
    scheduler = google_service_account.runtime["scheduler"]
  }
}
