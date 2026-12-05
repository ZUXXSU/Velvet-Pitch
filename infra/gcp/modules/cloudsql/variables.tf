variable "project_id" {
  type = string
}

variable "name" {
  type = string
}

variable "region" {
  type = string
}

variable "backup_location" {
  description = "Custom backup location (DR region), never the default multi-region."
  type        = string
}

variable "network_id" {
  type = string
}

variable "psa_connection" {
  description = "Dependency anchor: Private Services Access connection id."
  type        = string
}

variable "kms_key_id" {
  type = string
}

variable "tier" {
  type = string
}

variable "availability_type" {
  description = "REGIONAL (HA) | ZONAL"
  type        = string
}

variable "disk_size_gb" {
  type = number
}

variable "retained_backups" {
  type = number
}

variable "deletion_protection" {
  type = bool
}

variable "database_name" {
  type    = string
  default = "velvet"
}

variable "user_name" {
  type    = string
  default = "velvet"
}

variable "max_connections" {
  type    = number
  default = 200
}
