variable "name_prefix" {
  type = string
}

variable "secret_prefix" {
  type = string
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

variable "node_type" {
  type = string
}

variable "replica_count" {
  description = "0 = single node (small); 1 = primary + replica, Multi-AZ failover (ha)."
  type        = number
}

variable "snapshot_retention_limit" {
  type    = number
  default = 1
}

variable "kms_key_arn" {
  description = "At-rest encryption key."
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

variable "log_retention_days" {
  type    = number
  default = 30
}

variable "logs_kms_key_arn" {
  type = string
}

variable "tags" {
  type    = map(string)
  default = {}
}
