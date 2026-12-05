variable "name_prefix" {
  type = string
}

variable "secret_prefix" {
  description = "Secrets Manager path prefix, e.g. velvet/prod."
  type        = string
}

variable "vpc_id" {
  type = string
}

variable "subnet_ids" {
  type = list(string)
}

variable "allowed_security_group_ids" {
  type = list(string)
}

variable "instance_class" {
  type = string
}

variable "allocated_storage" {
  type = number
}

variable "max_allocated_storage" {
  type = number
}

variable "multi_az" {
  type = bool
}

variable "backup_retention_period" {
  type = number
}

variable "deletion_protection" {
  type = bool
}

variable "kms_key_arn" {
  description = "RDS CMK (storage + Performance Insights)."
  type        = string
}

variable "secrets_kms_key_arn" {
  type = string
}

variable "dr_region" {
  type = string
}

variable "dr_secrets_kms_key_arn" {
  type = string
}

variable "db_name" {
  type    = string
  default = "velvet"
}

variable "master_username" {
  type    = string
  default = "velvet_admin"
}

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "tags" {
  type    = map(string)
  default = {}
}
