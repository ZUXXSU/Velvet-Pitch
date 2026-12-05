variable "name" {
  type = string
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

variable "vnet_id" {
  type = string
}

variable "delegated_subnet_id" {
  type = string
}

variable "sku_name" {
  description = "B_Standard_B2s (small) | GP_Standard_D2ds_v5 (ha)"
  type        = string
}

variable "storage_mb" {
  type    = number
  default = 32768
}

variable "high_availability" {
  description = "Zone-redundant HA (standby in another AZ)."
  type        = bool
  default     = false
}

variable "geo_redundant_backup" {
  description = "Geo-redundant backup to the paired region (South India). Create-time only."
  type        = bool
  default     = false
}

variable "backup_retention_days" {
  type    = number
  default = 7
}

variable "database_name" {
  type    = string
  default = "velvet"
}

variable "administrator_login" {
  type    = string
  default = "velvetadmin"
}

variable "log_analytics_workspace_id" {
  type    = string
  default = ""
}

variable "tags" {
  type    = map(string)
  default = {}
}
