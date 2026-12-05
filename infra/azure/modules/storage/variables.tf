variable "name" {
  description = "Globally unique storage account name (3-24 lowercase alphanumerics)."
  type        = string
}

variable "resource_group_name" {
  type = string
}

variable "location" {
  type = string
}

variable "replication_type" {
  description = "ZRS (small) | GZRS (ha, geo copy to South India)"
  type        = string
  default     = "ZRS"
}

variable "storage_identity_id" {
  description = "UAMI that unwraps the CMK."
  type        = string
}

variable "cmk_key_versionless_id" {
  description = "Key Vault key (versionless => auto-rotation)."
  type        = string
}

variable "app_principal_id" {
  type = string
}

variable "cors_allowed_origins" {
  description = "Origins allowed to PUT presigned (user-delegation SAS) uploads."
  type        = list(string)
}

variable "public_container" {
  type    = string
  default = "media-public"
}

variable "private_container" {
  type    = string
  default = "kyc-private"
}

variable "log_analytics_workspace_id" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
