variable "name" {
  description = "Globally unique Key Vault name (3-24 chars)."
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "tenant_id" {
  type = string
}

variable "app_principal_id" {
  description = "App UAMI principal (Secrets User + Crypto User)."
  type        = string
}

variable "storage_principal_id" {
  description = "Storage UAMI principal (Crypto Service Encryption User for the storage CMK)."
  type        = string
}

variable "operator_secret_keys" {
  description = "Env keys whose values are set by the operator (contract §5)."
  type        = list(string)
}

variable "log_analytics_workspace_id" {
  description = "Audit logs destination; empty disables diagnostics."
  type        = string
  default     = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
