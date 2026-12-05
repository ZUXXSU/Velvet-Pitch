variable "name_prefix" {
  type = string
}

variable "kms_key_arn" {
  description = "Primary-region vault key (RDS CMK)."
  type        = string
}

variable "dr_kms_key_arn" {
  description = "DR-region vault key (RDS CMK replica)."
  type        = string
}

variable "resource_arns" {
  description = "Resources to protect (RDS instance ARN)."
  type        = list(string)
}

variable "daily_retention_days" {
  type    = number
  default = 35
}

variable "monthly_retention_days" {
  type    = number
  default = 365
}

variable "enable_vault_lock" {
  description = "Governance-mode vault lock on the DR vault (ransomware resistance)."
  type        = bool
  default     = false
}

variable "tags" {
  type    = map(string)
  default = {}
}
