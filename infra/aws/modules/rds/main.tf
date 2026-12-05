resource "random_password" "master" {
  length           = 40
  special          = true
  override_special = "-_"
}

resource "aws_db_subnet_group" "this" {
  name       = "${var.name_prefix}-pg"
  subnet_ids = var.subnet_ids
  tags       = var.tags
}

resource "aws_security_group" "this" {
  name        = "${var.name_prefix}-pg"
  description = "Postgres: ingress from app tasks only"
  vpc_id      = var.vpc_id
  tags        = merge(var.tags, { Name = "${var.name_prefix}-pg" })
}

resource "aws_vpc_security_group_ingress_rule" "app" {
  for_each = toset(var.allowed_security_group_ids)

  security_group_id            = aws_security_group.this.id
  referenced_security_group_id = each.value
  ip_protocol                  = "tcp"
  from_port                    = 5432
  to_port                      = 5432
  description                  = "Postgres from app"
}

resource "aws_db_parameter_group" "this" {
  name        = "${var.name_prefix}-pg17"
  family      = "postgres17"
  description = "Velvet Pitch Postgres 17"

  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }

  parameter {
    name  = "log_min_duration_statement"
    value = "1000"
  }

  parameter {
    name  = "log_connections"
    value = "1"
  }

  parameter {
    name  = "log_disconnections"
    value = "1"
  }

  parameter {
    name         = "shared_preload_libraries"
    value        = "pg_stat_statements"
    apply_method = "pending-reboot"
  }

  parameter {
    name  = "idle_in_transaction_session_timeout"
    value = "60000"
  }

  tags = var.tags

  lifecycle {
    create_before_destroy = true
  }
}

data "aws_iam_policy_document" "monitoring_assume" {
  statement {
    actions = ["sts:AssumeRole"]
    principals {
      type        = "Service"
      identifiers = ["monitoring.rds.amazonaws.com"]
    }
  }
}

resource "aws_iam_role" "monitoring" {
  name               = "${var.name_prefix}-rds-monitoring"
  assume_role_policy = data.aws_iam_policy_document.monitoring_assume.json
  tags               = var.tags
}

resource "aws_iam_role_policy_attachment" "monitoring" {
  role       = aws_iam_role.monitoring.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AmazonRDSEnhancedMonitoringRole"
}

resource "aws_cloudwatch_log_group" "pg" {
  for_each = toset(["postgresql", "upgrade"])

  name              = "/aws/rds/instance/${var.name_prefix}-pg/${each.value}"
  retention_in_days = var.log_retention_days
  tags              = var.tags
}

resource "aws_db_instance" "this" {
  identifier     = "${var.name_prefix}-pg"
  engine         = "postgres"
  engine_version = "17"

  instance_class        = var.instance_class
  allocated_storage     = var.allocated_storage
  max_allocated_storage = var.max_allocated_storage
  storage_type          = "gp3"
  storage_encrypted     = true
  kms_key_id            = var.kms_key_arn

  db_name  = var.db_name
  username = var.master_username
  password = random_password.master.result
  port     = 5432

  multi_az               = var.multi_az
  db_subnet_group_name   = aws_db_subnet_group.this.name
  vpc_security_group_ids = [aws_security_group.this.id]
  publicly_accessible    = false
  parameter_group_name   = aws_db_parameter_group.this.name
  ca_cert_identifier     = "rds-ca-rsa2048-g1"
  network_type           = "IPV4"

  iam_database_authentication_enabled = true
  auto_minor_version_upgrade          = true
  allow_major_version_upgrade         = false
  apply_immediately                   = false

  backup_retention_period  = var.backup_retention_period
  backup_window            = "19:00-20:00"
  maintenance_window       = "sun:20:30-sun:21:30"
  copy_tags_to_snapshot    = true
  delete_automated_backups = false

  deletion_protection       = var.deletion_protection
  skip_final_snapshot       = !var.deletion_protection
  final_snapshot_identifier = var.deletion_protection ? "${var.name_prefix}-pg-final" : null

  performance_insights_enabled          = true
  performance_insights_kms_key_id       = var.kms_key_arn
  performance_insights_retention_period = 7
  monitoring_interval                   = 60
  monitoring_role_arn                   = aws_iam_role.monitoring.arn
  enabled_cloudwatch_logs_exports       = ["postgresql", "upgrade"]

  tags = merge(var.tags, { Name = "${var.name_prefix}-pg", Backup = "true" })

  depends_on = [aws_cloudwatch_log_group.pg]
}

locals {
  host_port = "${aws_db_instance.this.address}:${aws_db_instance.this.port}"
  userinfo  = "${var.master_username}:${urlencode(random_password.master.result)}"

  database_url        = "postgresql://${local.userinfo}@${local.host_port}/${var.db_name}?sslmode=no-verify"
  direct_database_url = "postgresql://${local.userinfo}@${local.host_port}/${var.db_name}?sslmode=require"

  urls = {
    DATABASE_URL        = local.database_url
    DIRECT_DATABASE_URL = local.direct_database_url
  }
}

resource "aws_secretsmanager_secret" "url" {
  for_each = toset(keys(local.urls))

  name                    = "${var.secret_prefix}/${each.value}"
  description             = "Velvet Pitch ${each.value} (managed by OpenTofu)"
  kms_key_id              = var.secrets_kms_key_arn
  recovery_window_in_days = 7

  replica {
    region     = var.dr_region
    kms_key_id = var.dr_secrets_kms_key_arn
  }

  tags = merge(var.tags, { SecretKey = each.value, ManagedValue = "infra" })
}

resource "aws_secretsmanager_secret_version" "url" {
  for_each = toset(keys(local.urls))

  secret_id     = aws_secretsmanager_secret.url[each.value].id
  secret_string = local.urls[each.value]
}
