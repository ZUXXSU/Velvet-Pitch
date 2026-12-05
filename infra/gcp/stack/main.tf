module "services" {
  source     = "../modules/project-services"
  project_id = var.project_id

  services = [
    "serviceusage.googleapis.com",
    "cloudresourcemanager.googleapis.com",
    "iam.googleapis.com",
    "iamcredentials.googleapis.com",
    "sts.googleapis.com",
    "compute.googleapis.com",
    "servicenetworking.googleapis.com",
    "networkconnectivity.googleapis.com",
    "run.googleapis.com",
    "sqladmin.googleapis.com",
    "memorystore.googleapis.com",
    "cloudkms.googleapis.com",
    "secretmanager.googleapis.com",
    "artifactregistry.googleapis.com",
    "containerscanning.googleapis.com",
    "cloudscheduler.googleapis.com",
    "eventarc.googleapis.com",
    "pubsub.googleapis.com",
    "storage.googleapis.com",
    "storagetransfer.googleapis.com",
    "monitoring.googleapis.com",
    "logging.googleapis.com",
    "cloudtrace.googleapis.com",
    "telemetry.googleapis.com",
    "certificatemanager.googleapis.com",
  ]
}

resource "google_service_account" "runtime" {
  for_each = {
    api       = "Velvet Pitch ${var.env} api"
    worker    = "Velvet Pitch ${var.env} worker + scheduled jobs"
    jobs      = "Velvet Pitch ${var.env} migrate job"
    scheduler = "Velvet Pitch ${var.env} Cloud Scheduler invoker"
  }

  project      = var.project_id
  account_id   = "sa-${each.key}-${var.env}"
  display_name = each.value

  depends_on = [module.services]
}

locals {
  runtime_project_roles = {
    api       = ["roles/cloudsql.client", "roles/cloudsql.instanceUser", "roles/logging.logWriter", "roles/cloudtrace.agent", "roles/monitoring.metricWriter"]
    worker    = ["roles/cloudsql.client", "roles/cloudsql.instanceUser", "roles/logging.logWriter", "roles/cloudtrace.agent", "roles/monitoring.metricWriter"]
    jobs      = ["roles/cloudsql.client", "roles/logging.logWriter"]
    scheduler = []
  }

  runtime_role_pairs = flatten([
    for sa, roles in local.runtime_project_roles : [for r in roles : { sa = sa, role = r }]
  ])
}

resource "google_project_iam_member" "runtime" {
  for_each = { for p in local.runtime_role_pairs : "${p.sa}|${p.role}" => p }

  project = var.project_id
  role    = each.value.role
  member  = "serviceAccount:${google_service_account.runtime[each.value.sa].email}"
}

resource "google_service_account_iam_member" "signer" {
  for_each = toset(["api", "worker"])

  service_account_id = google_service_account.runtime["api"].name
  role               = "roles/iam.serviceAccountTokenCreator"
  member             = "serviceAccount:${google_service_account.runtime[each.value].email}"
}

module "registry" {
  source     = "../modules/artifact-registry"
  project_id = var.project_id
  region     = var.region

  depends_on = [module.services]
}

module "kms" {
  source               = "../modules/kms"
  project_id           = var.project_id
  region               = var.region
  dr_region            = var.dr_region
  keyring_name         = var.keyring_name != "" ? var.keyring_name : "${var.project}-${var.env}"
  pii_protection_level = local.p.pii_protection

  depends_on = [module.services]
}

resource "google_kms_crypto_key_iam_member" "pii" {
  for_each = toset(["api", "worker"])

  crypto_key_id = module.kms.pii_key_id
  role          = "roles/cloudkms.cryptoKeyEncrypterDecrypter"
  member        = "serviceAccount:${google_service_account.runtime[each.value].email}"
}

module "secrets" {
  source            = "../modules/secret-manager"
  project_id        = var.project_id
  env               = var.env
  keys              = local.operator_secret_keys
  replica_locations = [var.region, var.dr_region]

  accessors = [
    "serviceAccount:${google_service_account.runtime["api"].email}",
    "serviceAccount:${google_service_account.runtime["worker"].email}",
  ]

  depends_on = [module.services]
}

module "certs" {
  source     = "../modules/certs"
  project_id = var.project_id
  name       = local.name
  domains    = local.domains

  depends_on = [module.services]
}

module "network" {
  source     = "../modules/network"
  project_id = var.project_id
  name       = local.name
  region     = var.region

  depends_on = [module.services]
}

module "cloudsql" {
  source              = "../modules/cloudsql"
  project_id          = var.project_id
  name                = local.name
  region              = var.region
  backup_location     = var.dr_region
  network_id          = module.network.network_id
  psa_connection      = module.network.psa_connection
  kms_key_id          = module.kms.sql_key_id
  tier                = local.p.sql_tier
  availability_type   = local.p.sql_availability
  disk_size_gb        = local.p.sql_disk_gb
  retained_backups    = local.p.sql_backups
  max_connections     = local.p.sql_max_connections
  deletion_protection = local.p.deletion_protection
}

module "memorystore" {
  source                    = "../modules/memorystore"
  project_id                = var.project_id
  name                      = local.name
  region                    = var.region
  network_id                = module.network.network_id
  service_connection_policy = module.network.memorystore_policy
  node_type                 = local.p.valkey_node_type
  replica_count             = local.p.valkey_replicas
  multi_zone                = local.p.valkey_multi_zone
  persistence               = local.p.valkey_persistence
  deletion_protection       = local.p.deletion_protection
}

module "infra_secrets" {
  source            = "../modules/secret-manager"
  project_id        = var.project_id
  env               = var.env
  keys              = local.infra_secret_keys
  managed_keys      = local.infra_secret_keys
  replica_locations = [var.region, var.dr_region]

  values = {
    DATABASE_URL        = module.cloudsql.database_url
    DIRECT_DATABASE_URL = module.cloudsql.direct_database_url
    REDIS_URL           = module.memorystore.redis_url
  }
  accessors = [
    "serviceAccount:${google_service_account.runtime["api"].email}",
    "serviceAccount:${google_service_account.runtime["worker"].email}",
  ]
  key_accessors = {
    DATABASE_URL        = ["serviceAccount:${google_service_account.runtime["jobs"].email}"]
    DIRECT_DATABASE_URL = ["serviceAccount:${google_service_account.runtime["jobs"].email}"]
  }
}

module "storage" {
  source            = "../modules/gcs"
  project_id        = var.project_id
  name              = local.bucket_prefix
  region            = var.region
  dr_region         = var.dr_region
  kyc_kms_key_id    = module.kms.kyc_gcs_key_id
  kyc_dr_kms_key_id = module.kms.kyc_gcs_dr_key_id
  cors_origins      = local.cors_origins
  force_destroy     = local.p.force_destroy

  object_admins = [
    "serviceAccount:${google_service_account.runtime["api"].email}",
    "serviceAccount:${google_service_account.runtime["worker"].email}",
  ]

  depends_on = [module.services]
}

module "contract" {
  source = "../../modules/app-contract"

  cloud_provider              = "gcp"
  app_env                     = var.env
  log_level                   = var.log_level
  public_api_url              = local.urls["api"]
  public_web_url              = local.urls["web"]
  public_admin_url            = local.urls["admin"]
  cdn_url                     = local.urls["cdn"]
  redis_tls                   = true
  redis_cluster               = false
  storage_bucket_public       = module.storage.media_bucket
  storage_bucket_private      = module.storage.kyc_bucket
  storage_signed_url_ttl      = 300
  kms_key_id                  = module.kms.pii_key_id
  email_provider              = var.email_provider
  email_from                  = var.email_from
  razorpay_key_id             = var.razorpay_key_id
  razorpayx_account_no        = var.razorpayx_account_no
  meta_app_id                 = var.meta_app_id
  otp_provider                = var.otp_provider
  kyc_provider                = var.kyc_provider
  fcm_project_id              = var.fcm_project_id
  otel_exporter_otlp_endpoint = "https://telemetry.googleapis.com"
  cashfree_env                = var.cashfree_env
  admin_hosts                 = local.admin_hosts
  admin_allowed_cidrs         = var.admin_allowed_cidrs

  cloud_env = {
    GCP_PROJECT_ID      = var.project_id
    GCP_SIGNER_SA_EMAIL = google_service_account.runtime["api"].email
  }

  extra_env = {
    REDIS_TLS_CA = module.memorystore.ca_pem
  }

  secret_refs = merge(module.secrets.refs, module.infra_secrets.refs)
}

locals {
  secrets_ready = concat(module.secrets.versions_ready, module.infra_secrets.versions_ready)
}

module "api" {
  source = "../modules/run-service"

  project_id          = var.project_id
  region              = var.region
  name                = "${local.name}-api"
  image               = local.images["api"]
  service_account     = local.sa.api.email
  port                = 8080
  health_path         = "/v1/health"
  env                 = local.run_env["api"]
  secret_env          = module.contract.service_secret_refs["api"]
  cpu                 = local.p.api_cpu
  memory              = local.p.api_memory
  min_instances       = local.p.api_min
  max_instances       = local.p.api_max
  concurrency         = 80
  network_id          = module.network.network_id
  subnet_id           = module.network.run_subnet_id
  deletion_protection = local.p.deletion_protection
  secrets_ready       = local.secrets_ready

  depends_on = [
    google_project_iam_member.runtime,
    module.secrets,
    module.infra_secrets,
  ]
}

module "worker" {
  source = "../modules/run-worker-pool"

  project_id          = var.project_id
  region              = var.region
  name                = "${local.name}-worker"
  image               = local.images["worker"]
  service_account     = local.sa.worker.email
  env                 = local.run_env["worker"]
  secret_env          = module.contract.service_secret_refs["worker"]
  cpu                 = local.p.worker_cpu
  memory              = local.p.worker_memory
  instance_count      = local.p.worker_count
  network_id          = module.network.network_id
  subnet_id           = module.network.run_subnet_id
  deletion_protection = local.p.deletion_protection
  secrets_ready       = local.secrets_ready

  depends_on = [
    google_project_iam_member.runtime,
    module.secrets,
    module.infra_secrets,
  ]
}

module "migrate" {
  source = "../modules/run-job"

  project_id      = var.project_id
  region          = var.region
  name            = "${local.name}-migrate"
  image           = local.images["api"]
  command         = module.contract.migrate_command
  service_account = local.sa.jobs.email
  env             = local.run_env["migrate"]
  secret_env      = module.contract.service_secret_refs["migrate"]
  cpu             = "1"
  memory          = "1Gi"
  timeout_seconds = 1800
  max_retries     = 0
  network_id      = module.network.network_id
  subnet_id       = module.network.run_subnet_id
  secrets_ready   = module.infra_secrets.versions_ready

  depends_on = [google_project_iam_member.runtime]
}

module "jobs" {
  source   = "../modules/run-job"
  for_each = module.contract.scheduled_jobs

  project_id      = var.project_id
  region          = var.region
  name            = "${local.name}-${each.key}"
  image           = local.images["worker"]
  service_account = local.sa.worker.email
  env             = merge(local.run_env["worker"], { JOB_NAME = each.key })
  secret_env      = module.contract.service_secret_refs["worker"]
  cpu             = local.p.job_cpu
  memory          = local.p.job_memory
  timeout_seconds = each.value.timeout_seconds
  max_retries     = 1
  network_id      = module.network.network_id
  subnet_id       = module.network.run_subnet_id
  invokers        = ["serviceAccount:${local.sa.scheduler.email}"]
  secrets_ready   = local.secrets_ready

  depends_on = [google_project_iam_member.runtime]
}

module "schedules" {
  source   = "../modules/scheduler"
  for_each = module.contract.scheduled_jobs

  project_id            = var.project_id
  region                = var.region
  name                  = "${local.name}-${each.key}"
  description           = each.value.description
  job_id                = module.jobs[each.key].id
  schedule              = each.value.cron_ist
  time_zone             = "Asia/Kolkata"
  service_account_email = local.sa.scheduler.email
}

module "edge" {
  source              = "../modules/lb-cdn-armor"
  project_id          = var.project_id
  name                = local.name
  region              = var.region
  ip_address          = module.certs.ip_address
  certificate_id      = module.certs.certificate_id
  api_hosts           = [local.domains["api"], local.domains["web"]]
  admin_host          = var.admin_host_enabled ? local.admin_host : ""
  cdn_host            = local.domains["cdn"]
  api_service         = module.api.name
  media_bucket        = module.storage.media_bucket
  webhook_paths       = module.contract.webhook_paths
  admin_allowed_cidrs = var.admin_allowed_cidrs
}

module "kyc_scanner" {
  source              = "../modules/kyc-scanner"
  project_id          = var.project_id
  region              = var.region
  name                = local.name
  image               = local.images["kyc-scanner"]
  kyc_bucket          = module.storage.kyc_bucket
  kyc_kms_key_id      = module.kms.kyc_gcs_key_id
  gcs_service_agent   = module.storage.gcs_service_agent
  min_instances       = local.p.scanner_min
  network_id          = module.network.network_id
  subnet_id           = module.network.run_subnet_id
  force_destroy       = local.p.force_destroy
  deletion_protection = local.p.deletion_protection
}

module "observability" {
  source             = "../modules/observability"
  project_id         = var.project_id
  name               = local.name
  region             = var.region
  alarm_email        = var.alarm_email
  api_host           = local.domains["api"]
  log_retention_days = local.p.log_retention_days
  cloudsql_instance  = module.cloudsql.instance_name
  valkey_instance    = module.memorystore.instance_id

  depends_on = [module.services]
}
