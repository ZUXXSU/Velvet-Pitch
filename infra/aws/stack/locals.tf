data "aws_caller_identity" "current" {}

locals {
  name_prefix   = "${var.project}-${var.env}"
  secret_prefix = "${var.project}/${var.env}"
  is_prod       = var.env == "prod"

  api_fqdn    = "${var.api_subdomain}.${var.domain}"
  web_fqdn    = "${var.web_subdomain}.${var.domain}"
  admin_fqdn  = "${var.admin_subdomain}.${var.domain}"
  cdn_fqdn    = "${var.cdn_subdomain}.${var.domain}"
  origin_fqdn = "origin.${var.domain}"

  api_url   = "https://${local.api_fqdn}"
  web_url   = "https://${local.web_fqdn}"
  admin_url = var.admin_host_enabled ? "https://${local.admin_fqdn}/admin" : "https://${local.web_fqdn}/admin"
  cdn_url   = "https://${local.cdn_fqdn}"

  admin_hosts  = var.admin_host_enabled ? [local.admin_fqdn] : []
  edge_aliases = concat([local.web_fqdn, local.api_fqdn], local.admin_hosts)

  email_sender_domain = var.email_sender_domain != "" ? var.email_sender_domain : "mail.${var.domain}"
  email_from          = var.email_from != "" ? var.email_from : "no-reply@${local.email_sender_domain}"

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

  presets = {
    small = {
      api    = { cpu = 1024, memory = 2048, min = 1, max = 3 }
      worker = { cpu = 512, memory = 1024, min = 1, max = 1 }
      job    = { cpu = 1024, memory = 2048 }

      db_instance_class    = "db.t4g.medium"
      db_allocated_storage = 50
      db_max_storage       = 200
      db_multi_az          = false
      db_backup_retention  = 7
      db_max_connections   = 150
      valkey_node_type     = "cache.t4g.small"
      valkey_replicas      = 0
      valkey_snapshot_days = 1
      nat_gateways         = 1
      log_retention_days   = 30
      kms_deletion_days    = 7
      secret_recovery_days = 7
      backup_vault_lock    = false
    }
    ha = {
      api    = { cpu = 1024, memory = 2048, min = 2, max = 10 }
      worker = { cpu = 1024, memory = 2048, min = 2, max = 2 }
      job    = { cpu = 1024, memory = 2048 }

      db_instance_class    = "db.m7g.large"
      db_allocated_storage = 100
      db_max_storage       = 1000
      db_multi_az          = true
      db_backup_retention  = 14
      db_max_connections   = 600
      valkey_node_type     = "cache.m7g.large"
      valkey_replicas      = 1
      valkey_snapshot_days = 7
      nat_gateways         = 3
      log_retention_days   = 365
      kms_deletion_days    = 30
      secret_recovery_days = 30
      backup_vault_lock    = true
    }
  }

  p = local.presets[var.size_preset]

  services = {
    api    = { image = "api", port = 8080, health = "/v1/health", priority = 10 }
    worker = { image = "worker", port = 0, health = "", priority = 0 }
  }

  valkey_member_clusters = [for i in range(1 + local.p.valkey_replicas) : format("%s-valkey-%03d", local.name_prefix, i + 1)]

  lb_services = { for k, v in local.services : k => v if v.port > 0 }

  log_groups = {
    for k in ["api", "worker", "migrate", "jobs", "ecs-exec"] :
    k => "/ecs/${local.name_prefix}/${k}"
  }
}
