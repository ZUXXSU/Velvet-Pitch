variable "name_prefix" {
  type = string
}

variable "log_group_names" {
  description = "Application log groups to create (key -> name)."
  type        = map(string)
}

variable "log_retention_days" {
  type = number
}

variable "logs_kms_key_arn" {
  type = string
}

variable "alarm_email" {
  type = string
}

variable "alb_arn_suffix" {
  type = string
}

variable "target_group_arn_suffixes" {
  description = "service -> target group ARN suffix."
  type        = map(string)
}

variable "cluster_name" {
  type = string
}

variable "api_service_name" {
  type = string
}

variable "worker_service_name" {
  type = string
}

variable "rds_instance_id" {
  type = string
}

variable "rds_free_storage_threshold_bytes" {
  type    = number
  default = 10737418240
}

variable "rds_max_connections_threshold" {
  type    = number
  default = 300
}

variable "valkey_member_clusters" {
  type = list(string)
}

variable "scheduler_dlq_name" {
  type = string
}

variable "waf_edge_acl_name" {
  type = string
}

variable "waf_regional_acl_name" {
  type = string
}

variable "waf_blocked_threshold" {
  description = "Blocked requests per 5 minutes that page the on-call."
  type        = number
  default     = 2000
}

variable "tags" {
  type    = map(string)
  default = {}
}
