module "kms" {
  source = "../modules/kms"
  providers = {
    aws    = aws
    aws.dr = aws.dr
  }

  name_prefix             = local.name_prefix
  deletion_window_in_days = local.p.kms_deletion_days
}

module "network" {
  source = "../modules/network"

  name_prefix             = local.name_prefix
  vpc_cidr                = var.vpc_cidr
  az_count                = 3
  nat_gateway_count       = local.p.nat_gateways
  flow_log_retention_days = local.p.log_retention_days
  logs_kms_key_arn        = module.kms.logs_key_arn
}

module "registry" {
  source = "../modules/ecr"

  repository_prefix   = local.name_prefix
  repositories        = ["api", "worker"]
  replicate_to_region = local.is_prod ? var.dr_region : ""
}

module "secrets" {
  source = "../modules/secrets"

  name_prefix             = local.secret_prefix
  keys                    = local.operator_secret_keys
  kms_key_arn             = module.kms.pii_key_arn
  dr_region               = var.dr_region
  dr_kms_key_arn          = module.kms.dr_pii_key_arn
  recovery_window_in_days = local.p.secret_recovery_days
}

module "certs" {
  source = "../modules/certs"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  api_fqdn    = local.api_fqdn
  web_fqdn    = local.web_fqdn
  admin_fqdns = local.admin_hosts
  cdn_fqdn    = local.cdn_fqdn
  origin_fqdn = local.origin_fqdn
}

module "rds" {
  source = "../modules/rds"

  name_prefix                = local.name_prefix
  secret_prefix              = local.secret_prefix
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.data_subnet_ids
  allowed_security_group_ids = [aws_security_group.app.id]
  instance_class             = local.p.db_instance_class
  allocated_storage          = local.p.db_allocated_storage
  max_allocated_storage      = local.p.db_max_storage
  multi_az                   = local.p.db_multi_az
  backup_retention_period    = local.p.db_backup_retention
  deletion_protection        = local.is_prod
  kms_key_arn                = module.kms.rds_key_arn
  secrets_kms_key_arn        = module.kms.pii_key_arn
  dr_region                  = var.dr_region
  dr_secrets_kms_key_arn     = module.kms.dr_pii_key_arn
  log_retention_days         = local.p.log_retention_days
}

module "valkey" {
  source = "../modules/valkey"

  name_prefix                = local.name_prefix
  secret_prefix              = local.secret_prefix
  vpc_id                     = module.network.vpc_id
  subnet_ids                 = module.network.data_subnet_ids
  allowed_security_group_ids = [aws_security_group.app.id]
  node_type                  = local.p.valkey_node_type
  replica_count              = local.p.valkey_replicas
  snapshot_retention_limit   = local.p.valkey_snapshot_days
  kms_key_arn                = module.kms.pii_key_arn
  secrets_kms_key_arn        = module.kms.pii_key_arn
  dr_region                  = var.dr_region
  dr_secrets_kms_key_arn     = module.kms.dr_pii_key_arn
  log_retention_days         = local.p.log_retention_days
  logs_kms_key_arn           = module.kms.logs_key_arn
}

module "ses" {
  source = "../modules/ses"

  name_prefix     = local.name_prefix
  sender_domain   = local.email_sender_domain
  dmarc_rua       = "mailto:dmarc@${var.domain}"
  sns_kms_key_arn = module.kms.logs_key_arn
}

resource "random_password" "origin_verify" {
  length  = 48
  special = false
}

module "waf" {
  source = "../modules/waf"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  name_prefix         = local.name_prefix
  admin_allowed_cidrs = var.admin_allowed_cidrs
  admin_hosts         = local.admin_hosts
  webhook_paths       = module.contract.webhook_paths
  alb_arn             = aws_lb.this.arn
  log_retention_days  = 400
}

module "storage" {
  source = "../modules/s3-cdn"
  providers = {
    aws    = aws
    aws.dr = aws.dr
  }

  name_prefix          = local.name_prefix
  kyc_kms_key_arn      = module.kms.kyc_key_arn
  dr_kyc_kms_key_arn   = module.kms.dr_kyc_key_arn
  cors_allowed_origins = distinct([for h in local.edge_aliases : "https://${h}"])
  edge_certificate_arn = aws_acm_certificate_validation.edge.certificate_arn
  app_aliases          = local.edge_aliases
  cdn_fqdn             = local.cdn_fqdn
  origin_fqdn          = local.origin_fqdn
  origin_verify_secret = random_password.origin_verify.result
  edge_cache_paths     = module.contract.edge_cache_paths
  web_acl_arn          = module.waf.edge_web_acl_arn
}

module "contract" {
  source = "../../modules/app-contract"

  cloud_provider              = "aws"
  app_env                     = var.env
  log_level                   = var.log_level
  public_api_url              = local.api_url
  public_web_url              = local.web_url
  public_admin_url            = local.admin_url
  cdn_url                     = local.cdn_url
  redis_tls                   = true
  redis_cluster               = false
  storage_bucket_public       = module.storage.media_bucket
  storage_bucket_private      = module.storage.kyc_bucket
  storage_signed_url_ttl      = 300
  kms_key_id                  = module.kms.pii_key_arn
  email_provider              = var.email_provider
  email_from                  = local.email_from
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
    AWS_REGION = var.region
  }

  secret_refs = merge(
    module.secrets.secret_arns,
    module.rds.secret_arns,
    { REDIS_URL = module.valkey.secret_arn },
  )
}

module "observability" {
  source = "../modules/observability"
  providers = {
    aws           = aws
    aws.us_east_1 = aws.us_east_1
  }

  name_prefix                   = local.name_prefix
  log_group_names               = local.log_groups
  log_retention_days            = local.p.log_retention_days
  logs_kms_key_arn              = module.kms.logs_key_arn
  alarm_email                   = var.alarm_email
  alb_arn_suffix                = aws_lb.this.arn_suffix
  target_group_arn_suffixes     = { for k, tg in aws_lb_target_group.this : k => tg.arn_suffix }
  cluster_name                  = local.name_prefix
  api_service_name              = "api"
  worker_service_name           = "worker"
  rds_instance_id               = module.rds.instance_id
  rds_max_connections_threshold = local.p.db_max_connections
  valkey_member_clusters        = local.valkey_member_clusters
  scheduler_dlq_name            = module.scheduler.dlq_name
  waf_edge_acl_name             = module.waf.web_acl_names["edge"]
  waf_regional_acl_name         = module.waf.web_acl_names["regional"]
}

module "migrate" {
  source = "../modules/ecs-job"

  family             = "${local.name_prefix}-migrate"
  container_name     = "migrate"
  image              = "${module.registry.registry_url}/api:${var.image_tag}"
  command            = module.contract.migrate_command
  cpu                = local.p.job.cpu
  memory             = local.p.job.memory
  environment        = module.contract.service_env["migrate"]
  secrets            = module.contract.service_secret_refs["migrate"]
  task_role_arn      = aws_iam_role.task_backend.arn
  execution_role_arn = aws_iam_role.execution.arn
  log_group_name     = module.observability.log_group_names["migrate"]
}

module "jobs" {
  source = "../modules/ecs-job"

  family             = "${local.name_prefix}-worker-job"
  container_name     = "worker"
  image              = "${module.registry.registry_url}/worker:${var.image_tag}"
  cpu                = local.p.job.cpu
  memory             = local.p.job.memory
  environment        = module.contract.service_env["worker"]
  secrets            = module.contract.service_secret_refs["worker"]
  task_role_arn      = aws_iam_role.task_backend.arn
  execution_role_arn = aws_iam_role.execution.arn
  log_group_name     = module.observability.log_group_names["jobs"]
}

module "scheduler" {
  source = "../modules/scheduler"

  name_prefix                = local.name_prefix
  jobs                       = module.contract.scheduled_jobs
  cluster_arn                = aws_ecs_cluster.this.arn
  task_definition_arn        = module.jobs.task_definition_arn
  task_definition_family_arn = module.jobs.task_definition_arn_without_revision
  container_name             = module.jobs.container_name
  task_role_arn              = aws_iam_role.task_backend.arn
  execution_role_arn         = aws_iam_role.execution.arn
  subnet_ids                 = module.network.app_subnet_ids
  security_group_ids         = [aws_security_group.app.id]
}

module "backup" {
  source = "../modules/backup"
  providers = {
    aws    = aws
    aws.dr = aws.dr
  }

  name_prefix            = local.name_prefix
  kms_key_arn            = module.kms.rds_key_arn
  dr_kms_key_arn         = module.kms.dr_rds_key_arn
  resource_arns          = [module.rds.instance_arn]
  daily_retention_days   = 35
  monthly_retention_days = 365
  enable_vault_lock      = local.p.backup_vault_lock
}
