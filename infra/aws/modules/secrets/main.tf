resource "aws_secretsmanager_secret" "this" {
  for_each = toset(var.keys)

  name                    = "${var.name_prefix}/${each.value}"
  description             = "Velvet Pitch runtime secret ${each.value} (set via velvet secrets set)"
  kms_key_id              = var.kms_key_arn
  recovery_window_in_days = var.recovery_window_in_days

  replica {
    region     = var.dr_region
    kms_key_id = var.dr_kms_key_arn
  }

  tags = merge(var.tags, { SecretKey = each.value, ManagedValue = "operator" })
}

resource "aws_secretsmanager_secret_version" "placeholder" {
  for_each = toset(var.keys)

  secret_id     = aws_secretsmanager_secret.this[each.value].id
  secret_string = "__SET_ME__"

  lifecycle {
    ignore_changes = [secret_string, version_stages]
  }
}
