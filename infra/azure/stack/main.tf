locals {
  name_prefix = "${var.project}-${var.env}"
  compact     = replace(local.name_prefix, "-", "")

  tags = {
    project    = var.project
    env        = var.env
    managed_by = "opentofu"
  }

  admin_host = "${var.admin_subdomain}.${var.domain}"

  hostnames = merge(
    {
      api = "${var.api_subdomain}.${var.domain}"
      app = "${var.web_subdomain}.${var.domain}"
      cdn = "${var.cdn_subdomain}.${var.domain}"
    },
    var.admin_host_enabled ? { admin = local.admin_host } : {},
  )

  api_url   = "https://${local.hostnames.api}"
  web_url   = "https://${local.hostnames.app}"
  admin_url = var.admin_host_enabled ? "https://${local.admin_host}/admin" : "https://${local.hostnames.app}/admin"
  cdn_url   = "https://${local.hostnames.cdn}"

  admin_hosts = var.admin_host_enabled ? [local.admin_host] : []
  web_origins = concat([local.web_url], var.admin_host_enabled ? ["https://${local.admin_host}"] : [])
  secret_keys = [
    "DATABASE_URL", "DIRECT_DATABASE_URL", "REDIS_URL", "JWT_PRIVATE_KEY",
    "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", "RAZORPAYX_KEY_ID", "RAZORPAYX_KEY_SECRET", "RAZORPAYX_WEBHOOK_SECRET",
    "CASHFREE_APP_ID", "CASHFREE_SECRET_KEY", "CASHFREE_WEBHOOK_SECRET", "CASHFREE_PAYOUT_CLIENT_ID",
    "CASHFREE_PAYOUT_CLIENT_SECRET", "CASHFREE_PAYOUT_PUBLIC_KEY",
    "META_APP_SECRET", "YOUTUBE_API_KEY", "OTP_API_KEY", "KYC_API_KEY", "FCM_CREDENTIALS", "EMAIL_API_KEY",
  ]

  presets = {
    small = {
      acr_sku             = "Standard"
      pg_sku              = "B_Standard_B2s"
      pg_storage_mb       = 32768
      pg_ha               = false
      pg_geo_backup       = false
      pg_backup_days      = 7
      redis_sku           = "Balanced_B0"
      redis_ha            = false
      aca_zone_redundant  = false
      storage_replication = "ZRS"
      log_retention_days  = 30
      api                 = { cpu = 0.5, memory = "1Gi", min = 1, max = 3 }
      worker              = { cpu = 0.5, memory = "1Gi", min = 1, max = 1 }
      job                 = { cpu = 0.5, memory = "1Gi" }
    }
    ha = {
      acr_sku             = "Premium"
      pg_sku              = "GP_Standard_D2ds_v5"
      pg_storage_mb       = 131072
      pg_ha               = true
      pg_geo_backup       = true
      pg_backup_days      = 35
      redis_sku           = "Balanced_B1"
      redis_ha            = true
      aca_zone_redundant  = true
      storage_replication = "GZRS"
      log_retention_days  = 365
      api                 = { cpu = 1, memory = "2Gi", min = 2, max = 10 }
      worker              = { cpu = 1, memory = "2Gi", min = 1, max = 3 }
      job                 = { cpu = 1, memory = "2Gi" }
    }
  }

  p = local.presets[var.size_preset]

  image = {
    api    = "${module.registry.login_server}/api:${var.image_tag}"
    worker = "${module.registry.login_server}/worker:${var.image_tag}"
  }
}

resource "random_string" "suffix" {
  length  = 4
  upper   = false
  special = false
}

resource "azurerm_resource_group" "main" {
  name     = "rg-${local.name_prefix}"
  location = var.region
  tags     = local.tags
}

module "identity" {
  source = "../modules/identity"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  tags                = local.tags
}

module "network" {
  source = "../modules/network"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  location            = azurerm_resource_group.main.location
  vnet_cidr           = var.vnet_cidr
  tags                = local.tags
}

module "observability" {
  source = "../modules/observability"

  name_prefix          = local.name_prefix
  resource_group_name  = azurerm_resource_group.main.name
  location             = azurerm_resource_group.main.location
  retention_days       = local.p.log_retention_days
  alarm_email          = var.alarm_email
  api_container_app_id = module.api.id
  postgres_server_id   = module.postgres.id
  redis_id             = module.redis.id
  frontdoor_profile_id = module.certs.profile_id
  tags                 = local.tags
}

module "registry" {
  source = "../modules/acr"

  name                    = "acr${local.compact}${random_string.suffix.result}"
  resource_group_name     = azurerm_resource_group.main.name
  location                = azurerm_resource_group.main.location
  sku                     = local.p.acr_sku
  georeplication_location = var.dr_region
  pull_principal_ids      = { app = module.identity.app_principal_id }
  tags                    = local.tags
}

module "secrets" {
  source = "../modules/keyvault"

  name                 = "kv-${local.name_prefix}-${random_string.suffix.result}"
  resource_group_name  = azurerm_resource_group.main.name
  location             = azurerm_resource_group.main.location
  tenant_id            = var.tenant_id
  app_principal_id     = module.identity.app_principal_id
  storage_principal_id = module.identity.storage_principal_id
  operator_secret_keys = module.contract_keys.operator_secret_keys
  tags                 = local.tags
}

module "certs" {
  source = "../modules/certs"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  sku_name            = var.frontdoor_sku
  hostnames           = local.hostnames
  tags                = local.tags
}

resource "azurerm_monitor_diagnostic_setting" "kv" {
  name                       = "diag-to-law"
  target_resource_id         = module.secrets.id
  log_analytics_workspace_id = module.observability.log_analytics_workspace_id

  enabled_log {
    category_group = "audit"
  }

  enabled_metric {
    category = "AllMetrics"
  }
}

module "postgres" {
  source = "../modules/postgres-flex"

  name                       = "psql-${local.name_prefix}-${random_string.suffix.result}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  tenant_id                  = var.tenant_id
  vnet_id                    = module.network.vnet_id
  delegated_subnet_id        = module.network.postgres_subnet_id
  sku_name                   = local.p.pg_sku
  storage_mb                 = local.p.pg_storage_mb
  high_availability          = local.p.pg_ha
  geo_redundant_backup       = local.p.pg_geo_backup
  backup_retention_days      = local.p.pg_backup_days
  log_analytics_workspace_id = module.observability.log_analytics_workspace_id
  tags                       = local.tags
}

module "redis" {
  source = "../modules/managed-redis"

  name                       = "amr-${local.name_prefix}-${random_string.suffix.result}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  sku_name                   = local.p.redis_sku
  high_availability          = local.p.redis_ha
  vnet_id                    = module.network.vnet_id
  private_endpoint_subnet_id = module.network.private_endpoints_subnet_id
  tags                       = local.tags
}

module "storage" {
  source = "../modules/storage"

  name                       = "st${local.compact}${random_string.suffix.result}"
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  replication_type           = local.p.storage_replication
  storage_identity_id        = module.identity.storage_id
  cmk_key_versionless_id     = module.secrets.storage_key_versionless_id
  app_principal_id           = module.identity.app_principal_id
  cors_allowed_origins       = local.web_origins
  log_analytics_workspace_id = module.observability.log_analytics_workspace_id
  tags                       = local.tags
}

module "defender" {
  source = "../modules/defender"

  storage_account_id       = module.storage.id
  enabled                  = var.enable_defender
  manage_subscription_plan = var.defender_manage_subscription_plan
}

module "email" {
  source = "../modules/acs-email"

  name_prefix         = local.name_prefix
  resource_group_name = azurerm_resource_group.main.name
  sender_domain       = var.email_sender_domain
  sender_username     = split("@", var.email_from)[0]
  app_principal_id    = module.identity.app_principal_id
  tags                = local.tags
}

resource "azurerm_key_vault_secret" "infra" {
  for_each = {
    DATABASE_URL        = module.postgres.database_url
    DIRECT_DATABASE_URL = module.postgres.direct_database_url
    REDIS_URL           = module.redis.redis_url
  }

  name         = lower(replace(each.key, "_", "-"))
  value        = each.value
  key_vault_id = module.secrets.id
  content_type = "text/plain"
  tags         = merge(local.tags, { env_key = each.key, managed_by = "opentofu" })

  depends_on = [module.secrets]
}

module "contract_keys" {
  source = "../../modules/app-contract"

  cloud_provider         = "azure"
  app_env                = var.env
  public_api_url         = local.api_url
  public_web_url         = local.web_url
  public_admin_url       = local.admin_url
  cdn_url                = local.cdn_url
  storage_bucket_public  = "media-public"
  storage_bucket_private = "kyc-private"
  kms_key_id             = "pending"
  email_provider         = var.email_provider
  email_from             = var.email_from
  cashfree_env           = var.cashfree_env
  admin_hosts            = local.admin_hosts
  admin_allowed_cidrs    = var.admin_allowed_cidrs

  cloud_env = {
    AZURE_CLIENT_ID              = "n/a"
    AZURE_STORAGE_ACCOUNT        = "n/a"
    AZURE_COMMUNICATION_ENDPOINT = "n/a"
  }

  secret_refs = { for k in local.secret_keys : k => "n/a" }
}

module "contract" {
  source = "../../modules/app-contract"

  cloud_provider              = "azure"
  app_env                     = var.env
  log_level                   = var.log_level
  public_api_url              = local.api_url
  public_web_url              = local.web_url
  public_admin_url            = local.admin_url
  cdn_url                     = local.cdn_url
  redis_tls                   = true
  redis_cluster               = false
  storage_bucket_public       = module.storage.public_container
  storage_bucket_private      = module.storage.private_container
  storage_signed_url_ttl      = 300
  kms_key_id                  = module.secrets.pii_key_versionless_id
  email_provider              = var.email_provider
  email_from                  = var.email_from
  razorpay_key_id             = var.razorpay_key_id
  razorpayx_account_no        = var.razorpayx_account_no
  meta_app_id                 = var.meta_app_id
  otp_provider                = var.otp_provider
  kyc_provider                = var.kyc_provider
  cashfree_env                = var.cashfree_env
  admin_hosts                 = local.admin_hosts
  admin_allowed_cidrs         = var.admin_allowed_cidrs
  fcm_project_id              = var.fcm_project_id
  otel_exporter_otlp_endpoint = var.otel_exporter_otlp_endpoint

  cloud_env = {
    AZURE_CLIENT_ID              = module.identity.app_client_id
    AZURE_STORAGE_ACCOUNT        = module.storage.name
    AZURE_COMMUNICATION_ENDPOINT = module.email.endpoint
  }

  extra_env = {
    APPLICATIONINSIGHTS_CONNECTION_STRING = nonsensitive(module.observability.app_insights_connection_string)
  }

  secret_refs = merge(
    module.secrets.secret_refs,
    { for k, s in azurerm_key_vault_secret.infra : k => s.versionless_id },
  )
}

module "aca_env" {
  source = "../modules/aca-env"

  name_prefix                = local.name_prefix
  resource_group_name        = azurerm_resource_group.main.name
  location                   = azurerm_resource_group.main.location
  infrastructure_subnet_id   = module.network.aca_subnet_id
  log_analytics_workspace_id = module.observability.log_analytics_workspace_id
  zone_redundant             = local.p.aca_zone_redundant
  tags                       = local.tags
}

module "api" {
  source = "../modules/aca-app"

  name                = "ca-${local.name_prefix}-api"
  resource_group_name = azurerm_resource_group.main.name
  environment_id      = module.aca_env.id
  image               = local.image.api
  registry_server     = module.registry.login_server
  identity_id         = module.identity.app_id
  cpu                 = local.p.api.cpu
  memory              = local.p.api.memory
  min_replicas        = local.p.api.min
  max_replicas        = local.p.api.max
  port                = 8080
  health_path         = "/v1/health"
  concurrent_requests = 80
  env                 = module.contract.service_env["api"]
  secret_refs         = module.contract.service_secret_refs["api"]
  tags                = local.tags

  depends_on = [module.registry, module.secrets]
}

module "worker" {
  source = "../modules/aca-app"

  name                = "ca-${local.name_prefix}-worker"
  resource_group_name = azurerm_resource_group.main.name
  environment_id      = module.aca_env.id
  image               = local.image.worker
  registry_server     = module.registry.login_server
  identity_id         = module.identity.app_id
  cpu                 = local.p.worker.cpu
  memory              = local.p.worker.memory
  min_replicas        = local.p.worker.min
  max_replicas        = local.p.worker.max
  port                = 0
  env                 = module.contract.service_env["worker"]
  secret_refs         = module.contract.service_secret_refs["worker"]
  tags                = local.tags

  depends_on = [module.registry, module.secrets]
}

module "migrate" {
  source = "../modules/aca-job"

  name                    = "${local.name_prefix}-migrate"
  resource_group_name     = azurerm_resource_group.main.name
  location                = azurerm_resource_group.main.location
  environment_id          = module.aca_env.id
  image                   = local.image.api
  registry_server         = module.registry.login_server
  identity_id             = module.identity.app_id
  cpu                     = local.p.job.cpu
  memory                  = local.p.job.memory
  trigger_type            = "Manual"
  replica_timeout_seconds = 1800
  replica_retry_limit     = 0
  command                 = module.contract.migrate_command
  env                     = module.contract.service_env["migrate"]
  secret_refs             = module.contract.service_secret_refs["migrate"]
  tags                    = local.tags

  depends_on = [module.registry, module.secrets]
}

module "jobs" {
  source   = "../modules/aca-job"
  for_each = module.contract_keys.scheduled_jobs

  name                    = "${local.name_prefix}-${each.key}"
  resource_group_name     = azurerm_resource_group.main.name
  location                = azurerm_resource_group.main.location
  environment_id          = module.aca_env.id
  image                   = local.image.worker
  registry_server         = module.registry.login_server
  identity_id             = module.identity.app_id
  cpu                     = local.p.job.cpu
  memory                  = local.p.job.memory
  trigger_type            = "Schedule"
  cron_expression         = each.value.cron_utc
  replica_timeout_seconds = each.value.timeout_seconds
  replica_retry_limit     = 1
  env                     = merge(module.contract.service_env["worker"], { JOB_NAME = each.key })
  secret_refs             = module.contract.service_secret_refs["worker"]
  tags                    = local.tags

  depends_on = [module.registry, module.secrets]
}

module "frontdoor" {
  source = "../modules/frontdoor"

  name_prefix                = local.name_prefix
  resource_group_name        = azurerm_resource_group.main.name
  profile_id                 = module.certs.profile_id
  sku_name                   = module.certs.sku_name
  custom_domain_ids          = module.certs.custom_domain_ids
  admin_host                 = var.admin_host_enabled ? local.admin_host : ""
  api_origin_host            = module.api.fqdn
  media_blob_host            = module.storage.blob_host
  media_container            = module.storage.public_container
  edge_cache_paths           = module.contract_keys.edge_cache_paths
  webhook_paths              = module.contract_keys.webhook_paths
  admin_allowed_cidrs        = var.admin_allowed_cidrs
  log_analytics_workspace_id = module.observability.log_analytics_workspace_id
  tags                       = local.tags
}
